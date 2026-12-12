<?php
/* ==========================================================================
   Gemeinsame Basis für CMS, Inhalte und Galerien.

   Code (dieser Ordner, HTML, CSS, JS) kommt per Git auf den Server.
   Inhalte entstehen nur auf dem Server und werden von Git nie angefasst:
     content/   öffentlich — data.json und Projektbilder
     storage/   gesperrt   — Galerien, Backups, Login-Sperren
   ========================================================================== */

declare(strict_types=1);

const ROOT = __DIR__ . '/..';
const CONTENT = ROOT . '/content';
const STORAGE = ROOT . '/storage';
const GALLERIES = STORAGE . '/galleries';

// Erlaubte Dateien: Endung → Content-Type, mit dem sie ausgeliefert werden.
// Der echte Inhalt muss ebenfalls passen (MIME_OK) — sonst wird die Datei abgelehnt.
// Bewusst kein SVG/HTML: die könnten Script enthalten.
const IMAGE_TYPES = ['jpg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp', 'gif' => 'image/gif'];
const GALLERY_TYPES = IMAGE_TYPES + [
    'heic' => 'image/heic', 'mp4' => 'video/mp4', 'mov' => 'video/quicktime', 'm4v' => 'video/x-m4v', 'webm' => 'video/webm',
    'pdf' => 'application/pdf',
];
const MIME_OK = [
    'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif',
    'video/mp4', 'video/quicktime', 'video/x-m4v', 'video/webm', 'video/x-matroska', 'application/mp4',
];
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const LOOP_TYPES = ['mp4' => 'video/mp4', 'webm' => 'video/webm'];   // kurze Video-Loops im Portfolio
const MAX_LOOP_BYTES = 60 * 1024 * 1024;
// Pfad eines Bildes oder Loops im Portfolio (alles andere lehnt der Server ab)
const MEDIA_PATH = '#^content/(img/[a-z0-9-]+\.(jpg|png|webp|gif)|video/[a-z0-9-]+\.(mp4|webm))$#';
// PDF-Dokumente zu Projekten (z. B. Plakate, Broschüren, Präsentationen)
const DOC_PATH = '#^content/docs/[a-z0-9-]+\.pdf$#';
const MAX_DOC_BYTES = 40 * 1024 * 1024;
const MAX_GALLERY_BYTES = 8 * 1024 * 1024 * 1024;
const SESSION_IDLE = 2 * 3600;   // nach 2 Stunden ohne Aktivität abgemeldet (jeder Klick im CMS verlängert)

// Grösstes Upload-Stück, das der Server annimmt (php.ini: upload_max_filesize / post_max_size)
function uploadLimit(): int
{
    $bytes = function (string $v): int {
        $n = (int) $v;
        return match (strtolower(substr(trim($v), -1))) { 'g' => $n << 30, 'm' => $n << 20, 'k' => $n << 10, default => $n };
    };
    return min($bytes((string) ini_get('upload_max_filesize')), $bytes((string) ini_get('post_max_size')));
}

function config(): array
{
    static $config = null;
    $file = __DIR__ . '/config.local.php';
    return $config ??= is_file($file) ? (array) require $file : [];
}

/* ── Ordner beim ersten Aufruf anlegen ──────────────────────── */
function ensureStorage(): void
{
    foreach ([CONTENT . '/img', CONTENT . '/video', CONTENT . '/docs', GALLERIES, STORAGE . '/tmp', STORAGE . '/backups'] as $dir) {
        if (!is_dir($dir)) mkdir($dir, 0755, true);
    }
    if (!is_file(STORAGE . '/.htaccess')) file_put_contents(STORAGE . '/.htaccess', "Require all denied\n");
    // Keine Ordner-Listen, auch falls der Server sie erlauben würde
    foreach ([CONTENT, CONTENT . '/img', CONTENT . '/video', CONTENT . '/docs', STORAGE] as $dir) if (!is_file("$dir/index.html")) touch("$dir/index.html");
    // Hochgeladene Dateien dürfen nie als Script laufen
    if (!is_file(CONTENT . '/.htaccess')) {
        file_put_contents(CONTENT . '/.htaccess', "<FilesMatch \"\\.(php\\d?|phtml|phar|pl|py|cgi|sh|htaccess)$\">\n  Require all denied\n</FilesMatch>\n");
    }
    // Erster Start: Inhalte aus setup/ übernehmen
    if (!is_file(CONTENT . '/data.json')) {
        copy(ROOT . '/setup/data.json', CONTENT . '/data.json');
        foreach (glob(ROOT . '/setup/img/*') ?: [] as $file) copy($file, CONTENT . '/img/' . basename($file));
    }
    migrateContent();
    migrateTexts();
}

// Umstellung v3: Texte in neuer Tonalität (setup/texte-v3.json: alter Text → neuer Text).
// Ersetzt nur Texte, die noch exakt dem alten Stand entsprechen — selbst Geändertes bleibt.
function migrateTexts(): void
{
    $file = CONTENT . '/data.json';
    $d = readJson($file, null);
    if (!is_array($d) || ($d['VERSION'] ?? 0) >= 3) return;
    if ((readJson(ROOT . '/setup/data.json')['VERSION'] ?? 0) < 3) return;   // Deploy noch nicht fertig
    $map = readJson(ROOT . '/setup/texte-v3.json', null);
    if (!is_array($map)) return;

    $lock = fopen(STORAGE . '/migrate.lock', 'c');
    flock($lock, LOCK_EX);
    $d = readJson($file, null);
    if (!is_array($d) || ($d['VERSION'] ?? 0) >= 3) return;
    copy($file, STORAGE . '/backups/data-vor-texten-' . date('Ymd-His') . '.json');
    array_walk_recursive($d, function (&$value) use ($map) {
        if (is_string($value) && isset($map[$value])) $value = $map[$value];
    });
    $d['VERSION'] = 3;
    writeJson($file, $d);
    flock($lock, LOCK_UN);
}

// Einmalige Umstellung älterer Inhalte (erkennbar am fehlenden «Wer»-Bereich):
// neue Disziplinen Video, Branding/Web, Kampagnen, Architektur und der Wer-Bereich fürs CMS.
// Vorher wird ein Backup in storage/backups/ abgelegt.
function migrateContent(): void
{
    $file = CONTENT . '/data.json';
    $d = readJson($file, null);
    if (!is_array($d) || isset($d['ABOUT'])) return;
    $lock = fopen(STORAGE . '/migrate.lock', 'c');
    flock($lock, LOCK_EX);
    $d = readJson($file, null);
    if (!is_array($d) || isset($d['ABOUT'])) return;   // ein paralleler Aufruf war schneller

    // Während eines Deploys kann setup/ noch alt sein — dann erst beim nächsten Aufruf umstellen
    $setup = readJson(ROOT . '/setup/data.json');
    if (!is_array($setup['ABOUT'] ?? null)) return;
    copy($file, STORAGE . '/backups/data-vor-umstellung-' . date('Ymd-His') . '.json');

    $d['CATS'] = $setup['CATS'];
    $old = array_column($d['DISCIPLINES'] ?? [], null, 'cat');
    $new = array_column($setup['DISCIPLINES'], null, 'cat');
    // Bestehende Texte behalten; Branding heisst neu Branding/Web, Kampagnen ersetzt Gestaltung
    $d['DISCIPLINES'] = array_map(fn ($cat) => $old[$cat] ?? $new[$cat], array_keys($d['CATS']));
    foreach ($d['PROJECTS'] as &$p) {
        if (($p['cat'] ?? '') === 'gestaltung' || !isset($d['CATS'][$p['cat'] ?? ''])) $p['cat'] = 'kampagnen';
    }
    unset($p);

    $d['ABOUT'] = $setup['ABOUT'];
    foreach (glob(ROOT . '/setup/img/*') ?: [] as $img) {
        if (!is_file(CONTENT . '/img/' . basename($img))) copy($img, CONTENT . '/img/' . basename($img));
    }
    $d['SOCIAL'] ??= [];
    writeJson($file, $d);
    flock($lock, LOCK_UN);
}

/* ── JSON-Dateien und Antworten ─────────────────────────────── */
function readJson(string $file, mixed $default = []): mixed
{
    if (!is_file($file)) return $default;
    return json_decode((string) file_get_contents($file), true) ?? $default;
}

// Erst in eine Temp-Datei, dann umbenennen — so ist eine Datei nie halb geschrieben
function writeJson(string $file, mixed $data): void
{
    $tmp = $file . '.' . bin2hex(random_bytes(4)) . '.tmp';
    file_put_contents($tmp, json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), LOCK_EX);
    rename($tmp, $file);
}

function respond(mixed $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function fail(string $message, int $status = 400): never
{
    respond(['error' => $message], $status);
}

function jsonBody(): array
{
    $data = json_decode((string) file_get_contents('php://input'), true);
    return is_array($data) ? $data : [];
}

/* ── Session, CSRF, Login ───────────────────────────────────── */
function startSession(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) return;
    session_name('ar_session');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'httponly' => true,
        'samesite' => 'Lax',
        'secure' => isHttps(),
    ]);
    ini_set('session.use_strict_mode', '1');   // keine vom Angreifer vorgegebenen Sitzungs-IDs
    session_start();
    $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
}

function isHttps(): bool
{
    return ($_SERVER['HTTPS'] ?? 'off') !== 'off' || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
}

function csrfToken(): string
{
    startSession();
    return $_SESSION['csrf'];
}

function checkCsrf(?string $token = null): void
{
    $token ??= $_SERVER['HTTP_X_CSRF'] ?? '';
    if (!hash_equals(csrfToken(), (string) $token)) fail('Sitzung abgelaufen — bitte Seite neu laden.', 403);
}

function isAdmin(): bool
{
    startSession();
    if (empty($_SESSION['admin']) || time() - ($_SESSION['seen'] ?? 0) > SESSION_IDLE) return false;
    $_SESSION['seen'] = time();
    return true;
}

// Zugang «nur ansehen» (für Dozierende): sieht das CMS, kann aber nichts ändern.
// Bewusst getrennt von isAdmin(): Diese Sitzung öffnet keine Kunden-Galerien und keine Entwürfe auf der Website.
function isViewer(): bool
{
    startSession();
    if (empty($_SESSION['viewer']) || time() - ($_SESSION['seen'] ?? 0) > SESSION_IDLE) return false;
    $_SESSION['seen'] = time();
    return true;
}

function requireAdmin(): void
{
    if (!isAdmin()) fail('Nicht angemeldet', 401);
}

/* ── Sperre nach zu vielen Fehlversuchen ────────────────────── */
const MAX_ATTEMPTS = 5;
const ATTEMPT_WINDOW = 15 * 60;

// Fehlversuche werden pro Zweck und IP gezählt (die IP nur als Hash)
function attemptKey(string $scope): string
{
    return hash('sha256', $scope . '|' . ($_SERVER['REMOTE_ADDR'] ?? ''));
}

// Zählt Fehlversuche im Zeitfenster; mit $add wird einer dazugezählt
function failedAttempts(string $scope, bool $add = false): int
{
    $file = STORAGE . '/attempts.json';
    $key = attemptKey($scope);
    $all = readJson($file);
    $since = time() - ATTEMPT_WINDOW;
    foreach ($all as $k => $times) $all[$k] = array_values(array_filter($times, fn ($t) => $t > $since));
    if ($add) $all[$key][] = time();
    writeJson($file, array_filter($all));
    return count($all[$key] ?? []);
}

function guardAttempts(string $scope): void
{
    if (failedAttempts($scope) >= MAX_ATTEMPTS) fail('Zu viele Fehlversuche — bitte in 15 Minuten erneut versuchen.', 429);
}

function clearAttempts(string $scope): void
{
    $file = STORAGE . '/attempts.json';
    $all = readJson($file);
    unset($all[attemptKey($scope)]);
    writeJson($file, $all);
}

/* ── Dateien ────────────────────────────────────────────────── */
function slugify(string $s, int $max = 40): string
{
    $s = strtr(mb_strtolower($s), ['ä' => 'ae', 'ö' => 'oe', 'ü' => 'ue', 'ß' => 'ss', 'é' => 'e', 'è' => 'e', 'à' => 'a']);
    $s = trim(substr((string) preg_replace('/[^a-z0-9]+/', '-', $s), 0, $max), '-');
    return $s !== '' ? $s : 'datei';
}

function extensionOf(string $name): string
{
    return str_replace('jpeg', 'jpg', strtolower(pathinfo($name, PATHINFO_EXTENSION)));
}

// Echter Dateityp, erkannt am Inhalt (nicht an der Endung)
function mimeOf(string $path): string
{
    return (string) (new finfo(FILEINFO_MIME_TYPE))->file($path);
}

// Echtes PDF: Dateiart und die Kennung «%PDF-» ganz am Anfang (eine umbenannte HTML-Datei fällt durch)
function isPdf(string $path): bool
{
    return mimeOf($path) === 'application/pdf' && file_get_contents($path, false, null, 0, 5) === '%PDF-';
}

// Galerie-Datei: Inhalt muss zur Endung passen (PDF nur als .pdf, Bilder und Videos nach MIME_OK)
function contentAllowed(string $path, string $ext): bool
{
    return $ext === 'pdf' ? isPdf($path) : in_array(mimeOf($path), MIME_OK, true);
}

function uniqueName(string $dir, string $base, string $ext): string
{
    $name = "$base.$ext";
    for ($n = 2; is_file("$dir/$name"); $n++) $name = "$base-$n.$ext";
    return $name;
}

// Projekt-Adressen wie in js/utils.js (projectIds) — muss exakt gleich rechnen, sonst stimmen die Links nicht
// Text → Adressteil (wie slugify in js/utils.js): Umlaute ausschreiben, Akzente weg, alles andere zu «-»
function urlSlug(string $text, int $max = 40): string
{
    $s = strtr(mb_strtolower($text ?: 'projekt'), ['ä' => 'ae', 'ö' => 'oe', 'ü' => 'ue', 'ß' => 'ss']);
    $s = class_exists('Normalizer') ? (string) preg_replace('/[\x{0300}-\x{036f}]/u', '', Normalizer::normalize($s, Normalizer::FORM_D))
        : strtr($s, ['à' => 'a', 'á' => 'a', 'â' => 'a', 'è' => 'e', 'é' => 'e', 'ê' => 'e', 'ì' => 'i', 'í' => 'i', 'î' => 'i', 'ò' => 'o', 'ó' => 'o', 'ô' => 'o', 'ù' => 'u', 'ú' => 'u', 'û' => 'u', 'ç' => 'c', 'ñ' => 'n']);
    return substr(trim((string) preg_replace('/[^a-z0-9]+/', '-', $s), '-'), 0, $max) ?: 'projekt';
}

// Adresse jedes Projekts: der im CMS gesetzte Slug, sonst aus dem Titel; gleiche bekommen -2, -3 …
function projectSlugs(array $projects): array
{
    $seen = [];
    return array_map(function ($p) use (&$seen) {
        $custom = (string) ($p['slug'] ?? '');
        $base = preg_match('/^[a-z0-9]+(-[a-z0-9]+)*$/', $custom) ? $custom : urlSlug((string) ($p['title'] ?? ''));
        $id = $base;
        for ($n = 2; isset($seen[$id]); $n++) $id = "$base-$n";
        $seen[$id] = true;
        return $id;
    }, $projects);
}

// Projekte für die Website: jedes mit seiner Adresse (id, berechnet über alle Projekte, damit sie stabil bleibt),
// ausgeblendete (Entwürfe) nur, wenn ausdrücklich gewünscht (Vorschau für die angemeldete Person im CMS)
function publicProjects(array $projects, bool $withDrafts = false): array
{
    $ids = projectSlugs($projects);
    foreach ($projects as $i => &$p) $p['id'] = $ids[$i];
    unset($p);
    return array_values(array_filter($projects, fn ($p) => $withDrafts || empty($p['hidden'])));
}

/* ── Filme (YouTube/Vimeo): Vorschaubild auf den eigenen Server holen ── */
// Besucher sehen das echte Thumbnail sofort, laden dafür aber nichts von YouTube oder Vimeo.

// YouTube/Vimeo-Link → [Anbieter, ID, Vimeo-Hash] (gleiche Regeln wie filmEmbed in js/main.js)
function parseFilm(string $url): ?array
{
    if (preg_match('#^https://(?:(?:www\.|m\.)?youtube\.com/(?:watch\?(?:.*&)?v=|shorts/|embed/)|youtu\.be/)([A-Za-z0-9_-]{11})#', $url, $m)) return ['youtube', $m[1], ''];
    if (preg_match('#^https://(?:www\.|player\.)?vimeo\.com/(?:video/)?(\d+)(?:/([a-f0-9]+))?#', $url, $m)) return ['vimeo', $m[1], $m[2] ?? ''];
    return null;
}

function httpGet(string $url): ?string
{
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        // Nur https, auch bei Weiterleitungen: Der Server holt so nie etwas aus dem eigenen Netz oder über andere Protokolle
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_MAXREDIRS => 3, CURLOPT_TIMEOUT => 8,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_USERAGENT => 'Mozilla/5.0 (Portfolio)']);
        $body = curl_exec($ch);
        $ok = curl_getinfo($ch, CURLINFO_RESPONSE_CODE) === 200;
        return $ok && is_string($body) ? $body : null;
    }
    if (!str_starts_with($url, 'https://')) return null;
    $body = @file_get_contents($url, false, stream_context_create(['http' => ['timeout' => 8, 'user_agent' => 'Mozilla/5.0 (Portfolio)']]));
    return $body === false ? null : $body;
}

// Gibt den Pfad des gespeicherten Vorschaubilds zurück ('' wenn nicht möglich). Pro Film nur einmal geladen.
function filmThumb(string $url): string
{
    $film = parseFilm($url);
    if (!$film) return '';
    [$provider, $id, $hash] = $film;
    $name = "film-$provider-" . substr(md5($id), 0, 12) . '.jpg';
    $path = CONTENT . "/img/$name";
    if (is_file($path)) return "content/img/$name";

    $candidates = $provider === 'youtube'
        ? ["https://i.ytimg.com/vi/$id/maxresdefault.jpg", "https://i.ytimg.com/vi/$id/sddefault.jpg", "https://i.ytimg.com/vi/$id/hqdefault.jpg"]
        : [json_decode((string) httpGet('https://vimeo.com/api/oembed.json?width=1920&url=' . rawurlencode("https://vimeo.com/$id" . ($hash ? "/$hash" : ''))), true)['thumbnail_url'] ?? null];
    foreach (array_filter($candidates) as $src) {
        $data = httpGet($src);
        $img = $data ? @imagecreatefromstring($data) : false;
        if (!$img || imagesx($img) < 400) continue;   // YouTube liefert für fehlende Grössen ein winziges Ersatzbild
        imagejpeg(scaledTo($img, 2400), $path, 85);     // neu gespeichert: nur Bilddaten, nichts Fremdes
        return "content/img/$name";
    }
    return '';
}

/* ── Uploads in Stücken (Galerien, Video-Loops) ─────────────── */
// Hängt das empfangene Stück an. Gibt beim letzten Stück den Pfad der fertigen Datei zurück, sonst null.
function receiveChunk(int $maxBytes): ?string
{
    $id = (string) ($_POST['upload'] ?? '');
    $index = (int) ($_POST['index'] ?? -1);
    $total = (int) ($_POST['total'] ?? 0);
    $chunk = $_FILES['chunk'] ?? null;
    if (!preg_match('/^[a-z0-9]{12,40}$/', $id) || $index < 0 || $index >= $total) fail('Ungültiger Upload');
    if (!$chunk || $chunk['error'] !== UPLOAD_ERR_OK) fail('Upload-Teil fehlgeschlagen');

    $part = STORAGE . "/tmp/$id.part";
    if ($index === 0) @unlink($part);
    if ($index > 0 && !is_file($part)) fail('Upload unterbrochen — bitte neu starten');
    file_put_contents($part, fopen($chunk['tmp_name'], 'rb'), FILE_APPEND | LOCK_EX);
    if (filesize($part) > $maxBytes) {
        unlink($part);
        fail('Datei ist zu gross (max. ' . round($maxBytes / 1024 / 1024) . ' MB)');
    }
    if ($index < $total - 1) return null;
    // Liegengebliebene Teile von abgebrochenen Uploads aufräumen
    foreach (glob(STORAGE . '/tmp/*') ?: [] as $old) if (filemtime($old) < time() - 86400) @unlink($old);
    return $part;
}

/* ── Galerien ───────────────────────────────────────────────── */
function galleries(): array
{
    return readJson(STORAGE . '/galleries.json');
}

function saveGalleries(array $all): void
{
    writeJson(STORAGE . '/galleries.json', $all);
}

function validSlug(string $slug): bool
{
    return (bool) preg_match('/^[a-z0-9-]{1,60}$/', $slug);
}

function galleryDir(string $slug): string
{
    return GALLERIES . '/' . $slug;
}

function galleryExpired(array $g): bool
{
    return !empty($g['expires']) && strtotime($g['expires'] . ' 23:59:59') < time();
}

// Wer darf eine Galerie sehen? Wer das Passwort eingegeben hat — und du im CMS
function canViewGallery(string $slug): bool
{
    startSession();
    return isAdmin() || !empty($_SESSION['galleries'][$slug]);
}

// Für Downloads (api/file.php, api/zip.php): Galerie nur mit Passwort, abgelaufene nur noch im CMS
function galleryOrDeny(string $slug): array
{
    $gallery = validSlug($slug) ? (galleries()[$slug] ?? null) : null;
    if (!$gallery || !canViewGallery($slug) || (galleryExpired($gallery) && !isAdmin())) {
        http_response_code(403);
        exit('Kein Zugriff');
    }
    return $gallery;
}

function galleryFiles(string $slug): array
{
    $dir = galleryDir($slug);
    $files = [];
    foreach (glob("$dir/*") ?: [] as $path) {
        if (!is_file($path)) continue;
        $name = basename($path);
        $ext = extensionOf($name);
        $files[] = [
            'name' => $name,
            'size' => filesize($path),
            'kind' => $ext === 'pdf' ? 'pdf' : (str_starts_with(GALLERY_TYPES[$ext] ?? '', 'video/') ? 'video' : 'image'),
            'thumb' => isset(IMAGE_TYPES[$ext]) || is_file("$dir/thumbs/$name.jpg"),
        ];
    }
    usort($files, fn ($a, $b) => strnatcasecmp($a['name'], $b['name']));
    return $files;
}

/* ── Bild-Proxies: kleinere Versionen fürs schnelle Laden ─────── */
// Alles mit GD (bei Infomaniak vorhanden). Was nicht klappt, wird übersprungen — dann gilt das Original.

const VARIANT_WIDTHS = [480, 960, 1600, 2400];   // Portfolio-Bilder, als WebP
const MAX_DECODE_PIXELS = 40_000_000;            // grösser braucht zu viel Arbeitsspeicher

function loadImage(string $path): ?GdImage
{
    if (!function_exists('imagecreatefromstring')) return null;
    $info = @getimagesize($path);
    if (!$info || $info[0] * $info[1] > MAX_DECODE_PIXELS) return null;
    $img = @imagecreatefromstring((string) file_get_contents($path));
    if (!$img) return null;
    imagepalettetotruecolor($img);
    // Handy-Fotos speichern die Drehung nur als Info (EXIF) — hier wirklich drehen
    $orientation = $info[2] === IMAGETYPE_JPEG && function_exists('exif_read_data') ? (@exif_read_data($path)['Orientation'] ?? 1) : 1;
    $rotate = [3 => 180, 6 => -90, 8 => 90][$orientation] ?? 0;
    return $rotate ? imagerotate($img, $rotate, 0) : $img;
}

// Dateiname sicher in einem glob()-Muster verwenden (Sonderzeichen * ? [ ] maskieren)
function glob_escape(string $s): string
{
    return (string) preg_replace('/[\\*?\[\]]/', '\\\\$0', $s);
}

// Verkleinern mit gutem Resampling (statt des weichen, flimmernden bilinearen imagescale)
// und danach leicht nachschärfen, wie es Bildprogramme beim Verkleinern tun. Transparenz bleibt erhalten.
function resampled(GdImage $img, int $w, int $h): GdImage
{
    $out = imagecreatetruecolor($w, $h);
    imagealphablending($out, false);
    imagesavealpha($out, true);
    imagecopyresampled($out, $img, 0, 0, 0, 0, $w, $h, imagesx($img), imagesy($img));
    if ($w < imagesx($img) * 0.75) imageconvolution($out, [[0, -1, 0], [-1, 12, -1], [0, -1, 0]], 8, 0);
    return $out;
}

function scaledTo(GdImage $img, int $maxSide): GdImage
{
    $w = imagesx($img);
    $h = imagesy($img);
    $scale = $maxSide / max($w, $h);
    return $scale >= 1 ? $img : resampled($img, max(1, (int) round($w * $scale)), max(1, (int) round($h * $scale)));
}

// Galerie-Vorschauen als JPG in thumbs/: Übersicht (800 px), Grossansicht am Handy (1200 px)
// und auf grossen Bildschirmen (2000 px). Das Original lädt nur beim Download.
// Die «2» im Namen ist die Version: schärfere Vorschauen (Resampling, Nachschärfen, höhere Qualität).
// Ältere Vorschauen werden ersetzt, sobald die neue entsteht.
const GALLERY_PROXIES = [
    'thumb' => ['.t2.jpg', 800, 84, '.jpg'],
    'medium' => ['.m2.jpg', 1200, 85, '.medium.jpg'],
    'preview' => ['.p2.jpg', 2000, 86, '.preview.jpg'],
];

function galleryProxy(string $path, string $kind): ?string
{
    [$suffix, $size, $quality, $old] = GALLERY_PROXIES[$kind] ?? GALLERY_PROXIES['thumb'];
    $thumbs = dirname($path) . '/thumbs/' . basename($path);
    // Videos: Standbild aus dem Browser (beim Upload), liegt als <name>.jpg
    if (!isset(IMAGE_TYPES[extensionOf($path)])) return $kind === 'thumb' && is_file("$thumbs.jpg") ? "$thumbs.jpg" : null;
    if (is_file($thumbs . $suffix)) return $thumbs . $suffix;
    if (!($img = loadImage($path))) return null;
    if (!is_dir(dirname($thumbs))) mkdir(dirname($thumbs), 0755);
    imagejpeg(scaledTo($img, $size), $thumbs . $suffix, $quality);
    @unlink($thumbs . $old);
    return $thumbs . $suffix;
}

// Portfolio: WebP-Varianten neben dem Original, z. B. bild.jpg → bild.w480.webp, bild.w960.webp …
function variantFile(string $name, int $width): string
{
    return preg_replace('/\.\w+$/', ".w$width.webp", $name);
}

function makeVariants(string $path): ?array
{
    if (!function_exists('imagewebp') || extensionOf($path) === 'gif' || !($img = loadImage($path))) return null;
    $w = imagesx($img);
    $h = imagesy($img);
    $widths = array_values(array_unique([...array_filter(VARIANT_WIDTHS, fn ($x) => $x < $w), min($w, max(VARIANT_WIDTHS))]));
    foreach ($widths as $width) {
        $out = $width === $w ? $img : resampled($img, $width, max(1, (int) round($h * $width / $w)));
        imagesavealpha($out, true);
        imagewebp($out, dirname($path) . '/' . variantFile(basename($path), $width), 80);
    }
    return ['w' => $w, 'h' => $h, 'sizes' => $widths];
}

// Liste aller Varianten (storage/variants.json). Fehlende werden nachgeholt — pro Aufruf nur so viele,
// wie in $budget Sekunden passen, damit die Seite nie spürbar wartet.
function imageVariants(float $budget = 1.5): array
{
    $file = STORAGE . '/variants.json';
    $map = readJson($file);
    $start = microtime(true);
    $changed = false;
    foreach (glob(CONTENT . '/img/*') ?: [] as $path) {
        $name = basename($path);
        if (isset($map[$name]) || !preg_match('/^[a-z0-9-]+\.(jpg|png|webp)$/', $name)) continue;
        if (microtime(true) - $start > $budget) break;
        $map[$name] = makeVariants($path) ?? false;   // false: nicht möglich, nicht nochmals versuchen
        $changed = true;
    }
    if ($changed) writeJson($file, $map);
    return array_filter($map);
}

/* ── Dateien ausliefern (mit Range für Video-Spulen) ────────── */
function sendFile(string $path, string $downloadName, bool $attachment, ?string $type = null): never
{
    set_time_limit(0);
    session_write_close();   // lange Downloads blockieren sonst die Sitzung
    while (ob_get_level()) ob_end_clean();

    $size = filesize($path);
    $start = 0;
    $end = $size - 1;
    header('Accept-Ranges: bytes');
    if (preg_match('/bytes=(\d*)-(\d*)/', $_SERVER['HTTP_RANGE'] ?? '', $m)) {
        if ($m[1] === '') {
            $start = max(0, $size - (int) $m[2]);
        } else {
            $start = (int) $m[1];
            if ($m[2] !== '') $end = min((int) $m[2], $size - 1);
        }
        if ($start > $end) {
            http_response_code(416);
            header("Content-Range: bytes */$size");
            exit;
        }
        http_response_code(206);
        header("Content-Range: bytes $start-$end/$size");
    }
    // Typ kommt aus der Endungsliste, nie aus dem Dateiinhalt; die Sandbox verhindert jedes Script.
    // PDFs ohne Sandbox: sonst zeigt der Browser sie nicht an (Script im PDF läuft nur im Betrachter, siehe .htaccess)
    $type ??= GALLERY_TYPES[extensionOf($path)] ?? 'application/octet-stream';
    header("Content-Type: $type");
    header('Content-Security-Policy: ' . ($type === 'application/pdf' ? "frame-ancestors 'none'" : "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox"));
    header('Content-Length: ' . ($end - $start + 1));
    header('Content-Disposition: ' . ($attachment ? 'attachment' : 'inline') . "; filename*=UTF-8''" . rawurlencode($downloadName));
    header('Cache-Control: private, max-age=3600');
    header('X-Content-Type-Options: nosniff');

    $fp = fopen($path, 'rb');
    fseek($fp, $start);
    for ($left = $end - $start + 1; $left > 0 && !feof($fp) && !connection_aborted(); $left -= strlen($chunk)) {
        $chunk = (string) fread($fp, min(1 << 20, $left));
        echo $chunk;
        flush();
    }
    fclose($fp);
    exit;
}
