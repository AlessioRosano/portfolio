# Portfolio Alessio Rosano

**Live:** https://alessiorosano.ch

Mein Portfolio für **Video, Branding/Web, Kampagnen und Architektur**, entstanden im Modul **Interaktive Medien** an der FH Graubünden. Angefangen hat es als statische Seite. Geworden ist daraus ein kleines, selbst gebautes System:

- eine animierte Portfolio-Website
- ein eigenes **CMS** unter `/admin`, mit dem ich alles online pflege, ohne Code anzufassen
- **passwortgeschützte Download-Galerien**, über die ich Kund:innen Fotos und Videos übergebe
- ein **automatischer Deploy**: Ich pushe auf GitHub, der Code landet bei Infomaniak

---

## Inhalt

1. [Technik](#technik)
2. [Projektverlauf](#projektverlauf)
3. [Schwierigkeiten](#schwierigkeiten)
4. [Learnings](#learnings)
5. [Arbeitsweise](#arbeitsweise)
6. [Lokal arbeiten](#lokal-arbeiten)
7. [Ressourcen](#ressourcen)

---

## Technik

**Stack:** HTML, CSS (Custom Properties, `color-mix`), Vanilla JavaScript, GSAP 3 + ScrollTrigger, Lenis, PHP 8 ohne Framework, Apache (`.htaccess`), GitHub Actions. Bewusst ohne Build-Schritt, ohne npm und ohne Datenbank. Die Inhalte liegen in einer JSON-Datei.

```
portfolio/
├── index.html, arbeiten.html, disziplin.html, projekt.html   Website (Inhalte per JS aus der API)
├── impressum.html, datenschutz.html   Impressum und Datenschutzerklärung (im Footer verlinkt)
├── galerie.php          Galerie-Seite für Kund:innen (erreichbar als /galerie/<name>)
├── render.php           liefert die Seiten mit fertigem Inhalt für Crawler ohne JavaScript
├── sitemap.php          Sitemap mit Bildern aus den CMS-Inhalten (/sitemap.xml)
├── llms.php             Kurzfassung für KI-Systeme (/llms.txt)
├── css/style.css        Gestaltung; alle Farben aus einer Variable --bx
├── js/
│   ├── main.js          Inhalte laden, Seiten aufbauen, animieren
│   ├── art.js           Platzhalter-Grafiken als SVG
│   ├── utils.js         gemeinsame Helfer für Website und CMS
│   ├── galerie.js       Grossansicht der Galerie
│   ├── theme.js         zufällige Besuchsfarbe, vor dem ersten Zeichnen
│   └── vendor/          GSAP, ScrollTrigger, Lenis (lokal statt CDN)
├── spiele/             eigene Browser-Spiele, je ein Ordner (z. B. bring-me/), einbettbar auf der Projektseite
├── admin/               CMS (index.html + admin.js)
├── api/
│   ├── lib.php          Session, CSRF, Login-Sperre, Dateien, Bildvarianten, Daten-Umstellung
│   ├── data.php         öffentlich: Inhalte + Bildvarianten als JSON
│   ├── seo.php          gemeinsame Helfer für render.php, Sitemap und llms.txt (Meta, schema.org)
│   ├── stats.php, track.php   eigene Statistik: zählen (track.php) und auswerten (Tab «Statistik»)
│   ├── admin.php        CMS-Schnittstelle (Login, Speichern, Uploads, Galerien, Backup)
│   ├── file.php, zip.php   Galerie-Dateien, nur mit Passwort
├── setup/               Startinhalte für einen leeren Server
└── .github/workflows/deploy.yml
```

### Code und Inhalte getrennt

Die wichtigste Entscheidung im ganzen Projekt:

| | Wo es liegt | Wie es auf den Server kommt |
|---|---|---|
| **Code** (HTML, CSS, JS, PHP) | Git / GitHub | automatisch per GitHub Action |
| **Inhalte** (`content/`: Texte, Bilder, Loops) und **Geschütztes** (`storage/`: Galerien, Backups) | nur auf dem Server | über das CMS |

So überschreibt ein Deploy nie meine Inhalte, und grosse Kundenvideos landen nie in Git. `main.js` lädt beim Start `api/data.php` und baut daraus die Seiten auf. Erst danach starten Intro und Animationen.

### Website

- **Seiten:** Startseite mit Intro, endlosem Slider und den Bereichen Was, Wer und Kontakt. Dazu «Zeig mal» (alle Arbeiten, filterbar, als Bilder oder als Liste), je eine Disziplin-Seite (`disziplin.html?d=…`) und Projektseiten (`projekt.html?p=…`). Für vier Disziplinen gibt es eine einzige Vorlage.
- **Bilder mit Rollen:** Das Titelbild (erstes Bild oder Loop) ist die Vorschau im Slider. Für «Zeig mal» (Querformat), die Disziplin-Seite (abwechselnd Hoch- und Querformat) und das Bild, das am Desktop beim Überfahren einer Disziplin auf der Startseite die ganze Zeile füllt (breites Querformat, sonst gilt das Keyvisual), kann ich im CMS eigene Vorschaubilder setzen, sonst gilt das Titelbild.
- **«Zeig mal»:** Die Bilder hängen in wechselnden Grössen und Formaten wie in einer Ausstellung, mit Titel, Disziplin und Jahr darunter. In der Ansicht «Liste» stehen nur die Titel untereinander; am Desktop schwebt beim Überfahren das Vorschaubild neben dem Mauszeiger mit.
- **Projektseite:** aufgebaut wie eine Fallstudie. Zuoberst die Filme, bei Projekten ohne Film das **Keyvisual** über die ganze Breite. Darunter links der Steckbrief (Kunde, Disziplin, Jahr, Rolle, Tools), der beim Scrollen stehen bleibt, rechts Text und Galerie. Von zwei Hochformaten nebeneinander rutscht das rechte etwas tiefer. Einmal pro Projekt steht ein Querformat über die ganze Breite ohne Rand: Es beginnt auf der Breite des Rasters und wächst beim Scrollen bis an den Bildschirmrand. Danach läuft die Galerie auf derselben Linie weiter. Am Ende führt «Nächstes Projekt» mit Bild weiter. Bilder mit einer Rolle stehen nicht noch einmal in der Galerie. Hat ein Projekt sonst nichts, springt das Titelbild ein.
- **Typografie:** Neue Haas Grotesk Display (Adobe Fonts) als Grundschrift, für Text in Medium, für Überschriften und die grossen Namen in Bold. Dazu Instrument Serif kursiv als Stimme für Legenden (Disziplin, Rolle, Jahr), wie an einer Ausstellungswand, und eine kleine Grotesk für Bedienung und Angaben. JetBrains Mono gibt es nur noch für die Uhr im Handy-Menü. Die Navigation oben zeigt nur noch Name und Menüpunkte, Ort und Uhrzeit stehen im Footer. Gewichte und Laufweite sind als Stufen in `style.css` festgelegt (`--w-*`, `--track-*`), von den grossen Namen (enger) bis zum Fliesstext (minimal weiter). Die Schrift kommt von Adobes Servern; dabei sieht Adobe die IP-Adresse der Besuchenden, setzt aber keine Cookies.
- **Look:** Pro Besuch würfelt die Seite eine Farbe (Orange, Pink oder Blau), Favicon inklusive. Bilder haben keine runden Ecken, rund sind nur Knöpfe. Fotos sind farbig. Nur im Slider der Startseite und auf «Zeig mal» sind sie schwarz-weiss und werden beim Hover farbig, am Handy sind sie dort gleich farbig.
- **Raster:** Alles liegt auf 12 Spalten, und der Abstand zwischen den Spalten ist so breit wie der Seitenrand. Beides steht nur einmal in `style.css` (`--cols`, `--gutter`), alle Layouts und das Raster-Overlay holen sich die Werte dort. Am Desktop blendet die Taste G das Raster ein. Text und Bilder beginnen immer am Anfang einer Spalte: Steckbrief und Impressum-Titel links, Fliesstext ab Spalte 5, das Formular über 8 Spalten, der Footer in 4 × 3.
- **Desktop vs. Handy:** Am Desktop gibt es Smooth-Scroll mit Lenis, Hover-Effekte und einen eigenen Cursor. Am Handy scrollt die Seite nativ, Bilder sind gleich farbig, und es gibt ein Burger-Menü.
- **Videos:** Pro Projekt gehen beliebig viele Filme von YouTube oder Vimeo (bis 20). Der Player ist direkt eingebettet, ohne eigenes Overlay davor, und lädt erst, wenn er ins Bild scrollt (`youtube-nocookie.com`, Vimeo mit `dnt=1`). Das Vorschaubild für die Übersichten holt der Server einmalig und legt es selbst ab. Eigene kurze Loops (MP4/WebM) laufen stumm: am Desktop im Slider und auf «Zeig mal» beim Hover, auf den Disziplin-Seiten solange sie im Bild sind (`playInView`). Am Handy laufen sie überall immer (`playAlways`). In Übersichten erscheint nur ihr Standbild, damit die Startseite kein Video lädt.
- **Seitenübergänge:** Klicke ich auf ein Vorschaubild, wächst genau dieses Bild zum Keyvisual der Projektseite heran, die Navigation bleibt dabei stehen. Zurück im Verlauf schrumpft es wieder an seinen Platz. Das macht der Browser selbst (View Transitions, ohne Bibliothek). Browser ohne diese Technik wechseln wie bisher mit einem weissen Vorhang. Sonst bewegt sich beim Scrollen nur noch wenig: die grossen Überschriften, der Über-mich-Text und der Name im Footer. Bilder und Textblöcke blenden nicht mehr einzeln ein.
- **Loop im Namen:** Im grossen Namen unten auf jeder Seite läuft ein Loop aus meinen Arbeiten, sichtbar nur in den Buchstaben. Er blendet ein, sobald die Buchstaben gelandet sind, und lädt erst, wenn der Footer ins Bild kommt. Am Handy und bei «Bewegung reduzieren» steht dort sein Standbild. Welcher Loop, wähle ich im CMS unter «Allgemein». Ohne Wahl bleibt der Name weiss.
- **Rücksicht:** Wer «Bewegung reduzieren» eingestellt hat, bekommt keine automatisch laufenden Loops und keine Seitenübergänge.
- **Impressum und Datenschutz:** zwei ruhige Textseiten, verlinkt im Footer jeder Seite und der Galerien. Die Datenschutzerklärung richtet sich nach dem Schweizer Datenschutzgesetz und beschreibt, was hier wirklich passiert: eigene Statistik ohne Cookies, Schriften von Adobe und Google, Filme von YouTube und Vimeo, Galerie-Login. Adresse und E-Mail kommen aus dem CMS, damit ich sie nur an einer Stelle pflege.
- **Spiele:** Eigene Browser-Spiele liegen als Ordner unter `spiele/` und kommen wie der übrige Code per Deploy auf den Server. Im CMS trage ich beim Projekt nur den Ordner ein (z. B. `spiele/bring-me/`). Die Projektseite zeigt das Spiel dann zuoberst im Hochformat 9:16, so gross, dass es am Handy samt Rand zum Scrollen ins Bild passt. Darunter steht ein Link «Im Vollbild spielen». Damit ein Spiel keine Bilder anfragt, die es (noch) nicht gibt, liegt neben den Grafiken eine Liste der vorhandenen Dateien (`assets/manifest.json`).

### CMS

Erreichbar unter `/admin`, mit Passwort, am Desktop und am Handy. Dort pflege ich Projekte (Texte, Kunde, mehrere Film-Links, Bilder und Loops per Drag & Drop, pro Bild «Nicht beschneiden», Quer/Hoch in der Galerie und die Rollen Keyvisual, Vorschau «Zeig mal» und Vorschau Disziplin), Disziplinen, den Wer-Bereich, Social-Links, die Adresse fürs Impressum, den Loop im Footer-Namen und die Kunden-Galerien. In der Beschreibung lege ich mit `[Wort](https://…)` einen Link hinter ein Wort. Pro Projekt lade ich **PDFs** hoch (Plakat, Broschüre, Präsentation), die auf der Projektseite im Steckbrief als Links erscheinen, trage auf Wunsch ein eigenes **Spiel** aus `spiele/` ein und lege die **Adresse** selbst fest (z. B. `projekt.html?p=certum-50plus` statt einer aus dem Titel). Projekte kann ich **ausblenden** statt löschen: Neue Projekte starten als Entwurf und erscheinen erst, wenn ich sie einblende. Angemeldet sehe ich Entwürfe trotzdem über «Projekt ansehen», mit dem Hinweis «Entwurf». Der Tab **Medien** zeigt alle hochgeladenen Fotos, Loops und Film-Vorschauen auf einen Blick, mit dem Projekt, in dem sie stecken. Was nirgends mehr verwendet wird, ist markiert. **Speichern** (oder ⌘S) stellt alles sofort live. Der Server prüft dabei jedes Feld (`cleanData()`) und hebt die letzten 30 Stände als Backup auf. Grosse Dateien lädt das CMS in Stücken hoch, die Stückgrösse richtet sich nach dem Upload-Limit, das der Server meldet.

### Galerien

Eine Galerie hat einen Titel, ein automatisch erzeugtes Passwort und optional ein Ablaufdatum. Die **Adresse** ist kurz, z. B. `alessiorosano.ch/galerie/hochzeit-mueller`. Sie entsteht aus dem Titel oder ich lege sie selbst fest. Ältere Links mit `galerie.php?g=…` leiten automatisch auf die kurze Form weiter. Auch später lässt sie sich ändern: Der Server verschiebt dann Ordner und Einstellungen, und das CMS warnt, dass der alte Link nicht mehr funktioniert. Neben Fotos und Videos nimmt sie auch **PDFs** auf (z. B. Offerten, Druckdaten, Präsentationen): Sie erscheinen als eigene Kachel, öffnen sich im PDF-Betrachter des Browsers und landen im ZIP. Die Dateien liegen im gesperrten Ordner `storage/` und kommen nur über `api/file.php` raus, erst nach der Passwort-Prüfung. Die Übersicht zeigt Vorschauen mit 800 px. Die Grossansicht zeigt sofort diese Vorschau und tauscht sie dann gegen eine schärfere aus: am Handy 1200 px, auf grossen Bildschirmen 2000 px (der Browser wählt per `srcset`). Die Grossansicht geht als Vollbild auf dunklem Grund auf, die Seite dahinter scrollt nicht mit. Jedes Foto wird eingepasst, ob hoch oder quer. Am Desktop blättert man mit Pfeilen oder Pfeiltasten, am Handy durch Wischen, nach unten Wischen schliesst. Das Original lädt erst beim Download oder im ZIP. Beispiel mit einem 19-MB-Foto: Übersicht 180 KB, Grossansicht am Handy 480 KB, am Desktop 1,4 MB.

### Statistik

Ein eigener Tab im CMS zeigt, was auf der Seite passiert, ganz ohne Google Analytics oder einen anderen Dienst:

- **Besuche:** Aufrufe und Besucher:innen heute, in 7 und in 30 Tagen, dazu ein Balkendiagramm pro Tag
- **Geräte:** Desktop, Handy oder Tablet (aus der Browser-Kennung; neuere iPads melden sich wie ein Mac und werden am Touchscreen erkannt)
- **Meistgesehen und Herkunft:** die beliebtesten Seiten mit Projekttitel und von welchen Seiten Besucher:innen kamen (nur die Domain, z. B. linkedin.com)
- **Galerien:** wie oft jede Galerie geöffnet wurde, wie viele Dateien und ZIPs heruntergeladen wurden, und eine Liste der letzten Downloads mit Zeitpunkt
- **Speicher:** Anzahl und Grösse aller Dateien auf dem Server, aufgeteilt nach Art und pro Galerie

**Datenschutz:** Die Website meldet jeden Seitenaufruf per `sendBeacon` an `api/track.php`. Gespeichert werden nur Zahlen pro Tag in `storage/stats/` (von aussen gesperrt). Keine Cookies, keine IP-Adressen. Besucher:innen zählt ein Code aus IP, Browser und einem täglich neuen Zufallswert, der am nächsten Tag gelöscht wird. So weiss ich, wie viele Personen heute da waren, aber niemand ist über mehrere Tage verfolgbar. Bots und meine eigenen Besuche (angemeldet im CMS) zählen nicht.

### Performance

Bilder lädt der Browser als WebP-Varianten mit `srcset` (480 bis 2400 px), passend zur Anzeigegrösse. Die Varianten erzeugt der Server mit PHP/GD (`makeVariants()`), für ältere Bilder holt er sie nach und nach nach. **Ergebnis: Die Startseite lädt 126 KB statt 389 KB Bilddaten (−68 %).** In den Galerien wird ein 19-MB-Foto in der Übersicht zu 0,2 MB.

### SEO

Google führt JavaScript aus, die meisten KI-Crawler (ChatGPT, Claude, Perplexity) und Link-Vorschauen tun das nicht. Für sie wären die Seiten leer gewesen. Darum laufen die vier Seiten über `render.php`: Der Server setzt Titel, Beschreibung, Canonical, Vorschaubild und strukturierte Daten direkt ins HTML, dazu Überschrift, Texte und Links zu allen Disziplinen und Projekten. Danach baut `main.js` die Seite wie gewohnt auf, sichtbar ändert sich nichts. Unbekannte Projekte melden einen echten 404.

- **Strukturierte Daten (schema.org):** `WebSite`, `ProfilePage` und `Person` (Fachgebiete aus den Disziplinen und Stichworten, Sprachen, Social-Links), `CollectionPage` für «Zeig mal» und die Disziplinen, `CreativeWork` pro Projekt (mit Kunde, Bild, Rolle und Tools) und Breadcrumbs.
- **`/llms.txt`:** eine Kurzfassung für KI-Systeme nach llmstxt.org: wer ich bin, Steckbrief, Disziplinen, alle Projekte mit Link, Kontakt. Sie baut sich wie die Sitemap aus den CMS-Inhalten.
- **Sitemap mit Bildern**, eine einzige Adresse (`https://` ohne `www`, Canonical fest auf `alessiorosano.ch`), `robots.txt`, Favicon als echte Dateien, Sprache `de-CH`. Die Domain ist in der Google Search Console bestätigt.
- **Sicherheitsnetz:** Klappt in `render.php` etwas nicht, kommt die unveränderte HTML-Datei. Die Seite fällt nie aus.

### Sicherheit

Die Sicherheit beruht nicht darauf, dass der Code geheim ist. Darum ist das Repository öffentlich.

- **Zugang:** keine Zugangsdaten in Git, auf dem Server nur ein Hash des CMS-Passworts. Nach 5 Fehlversuchen ist 15 Minuten Pause. Sichere Session-Cookies und ein CSRF-Token bei jeder Änderung. Nach 2 Stunden ohne Aktivität meldet das CMS ab; wer dann wieder anmeldet, verliert nichts Ungespeichertes. Abmelden löscht auch das Cookie. Vorschaubilder von Filmen holt der Server nur über https.
- **Zugang zum Anschauen:** Ein zweites Passwort öffnet das CMS nur zum Anschauen, damit meine Dozierenden sehen, wie es aufgebaut ist. Alles ist sichtbar und lässt sich ausprobieren, gespeichert wird aber nichts: Der Server lehnt mit diesem Zugang jede Änderung, jeden Upload und das Backup ab, nicht nur die Oberfläche. Kunden-Galerien erscheinen nur als «Galerie 1», «Galerie 2» ohne Namen, Passwort und Bilder. Auch dieses Passwort liegt nur als GitHub-Secret (`VIEWER_PASSWORD`) vor, auf dem Server nur als Hash.
- **Uploads:** Geprüft wird der echte Dateiinhalt, nicht die Endung. SVG und HTML sind nie erlaubt. PDFs müssen wirklich PDFs sein (Dateiart und die Kennung `%PDF-` am Anfang), sonst lehnt der Server sie ab. Für PDFs gilt eine eigene CSP ohne Einbett-Verbot, sonst zeigt Chrome sie nicht an. Getestet habe ich das mit einem echten Apache, weil ein Fehler in der `.htaccess` die ganze Seite lahmlegt. Ausgeliefert wird mit fester Dateiart, `nosniff` und einer Sandbox-CSP.
- **Inhalte:** nur `https://`-Links und eigene Bildpfade, alle Texte werden escaped. Ausgeblendete Projekte filtert der Server heraus, bevor etwas öffentlich wird (Website, Sitemap, `llms.txt`), und die Rohdatei `content/data.json` ist von aussen gesperrt.
- **Server:** strenge Content-Security-Policy (nur eigene Scripts, als fremde Frames nur YouTube und Vimeo), HTTPS mit HSTS, interne Dateien gesperrt, keine PHP-Fehler im Browser. Einbetten ist überall verboten, ausser für die eigenen Spiele unter `spiele/`: Die dürfen in einem iframe laufen, aber nur auf meiner eigenen Website (eigene `.htaccess` mit `frame-ancestors 'self'`, getestet mit einem echten Apache). Im CMS nimmt der Server als Spiel nur einen Ordner unter `spiele/` an, der wirklich existiert.
- **Geprüft durch nachgestellte Angriffe:** SVG als Foto, HTML als Video, `javascript:`-Links, direkter Zugriff auf Galerie-Dateien, Brute Force. Alle werden abgewehrt.

### Deploy

```
git push (main) ──► GitHub Action
                    1. CMS-Passwort-Hash aus dem Secret erzeugen
                    2. per FTPS hochladen, ohne content/ und storage/
                ──► beim ersten Aufruf: Ordner anlegen, Daten bei Bedarf umstellen (mit Backup)
```

Die Secrets (`FTP_SERVER`, `FTP_USERNAME`, `FTP_PASSWORD`, `FTP_DIR`, `ADMIN_PASSWORD`) liegen nur bei GitHub. Die Actions sind auf feste Commits festgenagelt, der Workflow darf das Repository nur lesen.

---

## Projektverlauf

1. **Statische Website (September 2026):** HTML/CSS/JS mit GSAP, ScrollTrigger und Lenis. Gepflegt habe ich die Inhalte anfangs mit einem lokalen CMS, das über die File System Access API in `js/data.js` schrieb. Danach musste ich jedes Mal von Hand hochladen.
2. **Aufräumen:** eine Vorlage statt vier fast gleicher Disziplin-Seiten, Grafikfarben über CSS-Variablen, gemeinsame Helfer. Rund 15 % weniger Code bei gleichem Aussehen.
3. **Eigenes Online-CMS mit PHP:** Inhalte online pflegen und geschützte Galerien anbieten, das geht mit einer statischen Seite nicht. Ein Git-basiertes CMS hatte ich geprüft und verworfen: Geschützte Galerien und Videos passen nicht in ein Repository.
4. **Sicherheitsprüfung:** alle Angriffe lokal nachgestellt, eine echte Lücke und neun weitere Schwachstellen behoben.
5. **Live auf Infomaniak:** mit Zielordner als Secret, alte Dateien entfernt, HTTPS erzwungen.
6. **Inhalte und Daten-Umstellung:** neue Disziplinen, Standort St.Gallen, Wer-Bereich und Social-Links im CMS. Weil die Inhalte auf dem Server liegen, stellt eine automatische Umstellung sie nach dem Deploy um (`migrateContent()`).
7. **Bildvarianten:** `srcset` mit WebP, Vorschauen für Galerien, −68 % Bilddaten auf der Startseite.
8. **Google:** Sitemap, Canonical, Vorschau-Tags, strukturierte Daten, Search Console.
9. **Eigene Tonalität:** Über-mich-Text neu geschrieben und den Ton auf die ganze Seite übertragen, bis zu den Fehlermeldungen.
10. **Videos:** Filme mit Klick-zum-Laden, eigene Loops direkt aus dem CMS, Bilder auf Wunsch ohne Zuschnitt.
11. **Feinschliff:** Slider ohne Rahmen mit Hover-Effekt, zufällige Farbe pro Besuch statt Farbschalter, AR-Zeichen im Header.
12. **«Zeig mal» und Handy:** neue Seite mit allen Arbeiten, natives Scrollen und Burger-Menü am Handy, CMS fürs Handy, Quer/Hoch pro Galeriebild.
13. **Weniger Text:** Auf den Disziplin-Seiten sind Einleitung, Stichworte und «So gehe ich vor» ausgeblendet, nicht gelöscht (eine CSS-Regel). Dazu Loops, die auch dort laufen, und ein neues Feld «Kunde».
14. **Aufräumen, zweite Runde:** Doppelter Code in Website, CMS und PHP ist zusammengelegt (z. B. `loopVideo`, `galleryOrDeny()`). Jede Regel steht nur noch an einer Stelle. Getestet habe ich das, indem ich alte und neue Version nebeneinander laufen liess und die fertigen Seiten verglichen habe.
15. **Mehr Film, weniger Doppeltes:** mehrere Filme pro Projekt, Textlinks in der Beschreibung und der Tab «Medien» im CMS. Das Titelbild ist jetzt nur noch Vorschau und wiederholt sich auf der Projektseite nicht mehr. Filme stehen direkt als Player da, statt hinter einem Abspiel-Overlay.
16. **Bilder mit Rollen:** Für «Zeig mal» und die Disziplin-Seite braucht es mal Quer-, mal Hochformate. Darum kann ich pro Projekt eigene Vorschaubilder (für «Zeig mal», die Disziplin-Seite und die Startseite) und ein Keyvisual für die Projektseite wählen. Schwarz-weiss sind Fotos nur noch im Slider und auf «Zeig mal». Und im Über-mich-Text steht kein Wort mehr allein auf der letzten Zeile: Die letzten zwei Wörter jedes Absatzes hängen mit einem geschützten Leerzeichen zusammen. Das CMS sagt mir dabei, welches Format die Disziplin-Seite an dieser Stelle braucht.
17. **SEO und GEO:** Die Seiten kommen jetzt mit fertigem Inhalt vom Server (`render.php`), dazu mehr strukturierte Daten, eine Sitemap mit Bildern und `/llms.txt` für KI-Systeme.
18. **Entwürfe:** Projekte lassen sich im CMS ausblenden, ohne sie zu löschen. So kann ich in Ruhe an einem Beitrag arbeiten, bevor er online geht.
19. **Neue Typografie:** Neue Haas Grotesk Display statt Inter Tight, mit neu abgestimmten Gewichten, Laufweiten und Wortabständen. Dazu Umlaute, die in den grossen Titeln nicht mehr abgeschnitten werden.
20. **PDFs und eigene Adressen:** Im CMS lassen sich PDFs zu Projekten und in die passwortgeschützten Galerien hochladen, und die Adresse jeder Projektseite und jeder Galerie lässt sich selbst bestimmen.
21. **CMS aufgeräumt:** Der Projekt-Editor ist in Abschnitte gegliedert (Grunddaten, Text, Bilder & Loops, Vorschauen & Keyvisual, Film, Link & PDFs, Veröffentlichung), der Status ist ein Schalter «Online | Entwurf». Statt sechs Häkchen pro Bild gibt es eigene Plätze für Keyvisual und Vorschauen, lange Erklärungen sind aufklappbar. Galerie-Editor und Disziplinen sind genauso gegliedert.
22. **Eigene Statistik:** Besuche, Geräte, meistgesehene Seiten, Herkunft, Galerie-Downloads und Speicher in einem Tab «Statistik», datensparsam und ohne Fremddienst.
23. **Schnellere Galerien am Handy:** Die Grossansicht zeigt zuerst die schon geladene Vorschau und dann eine Version mit 1200 px statt 2000 px. Das ist rund dreimal leichter, das Original kommt erst beim Download.
24. **Galerie wie eine Foto-App:** Vollbild ohne durchscheinende Seite, Wischen zum Blättern und nach unten zum Schliessen, Zoomen mit zwei Fingern bleibt möglich.
25. **Schärfere Vorschauen:** Alle Bilder werden jetzt mit hochwertigem Resampling verkleinert und leicht nachgeschärft (vorher flimmerten feine Details), bei etwas höherer JPG-Qualität. Am Desktop hat die Galerie-Ansicht Pfeile und passt jedes Foto sauber ein. Bestehende Galerien bekommen die neuen Vorschauen beim ersten Öffnen oder per Knopf im CMS.
26. **Spiele auf der Projektseite:** Für das Modul Visualisieren V habe ich ein Browser-Spiel gebaut («Bring Me!», Migros, Arbeitstitel «Ab in den Korb!», die alte Adresse /spiele/ab-in-den-korb/ leitet weiter). Statt es irgendwo extern zu hosten, liegt es jetzt unter `spiele/` im Repo und läuft eingebettet auf seiner Projektseite. Dafür gibt es im CMS das Feld «Spiel», und die Sicherheitsregeln erlauben das Einbetten genau für diesen Ordner und nur auf der eigenen Seite. Später habe ich das Sortiment im Spiel auf echte Migros-Produkte umgestellt (z. B. M-Budget gegen M-Classic, El Tony Mate gegen Mate Zero), damit auch die Preisvielfalt sichtbar wird. Meine Zeichnungen kommen über ein kleines Skript ins Spiel: Es verkleinert sie auf 400 px und reduziert die Farbpalette. Die 14 Produkte von Level 1 wiegen so knapp 500 KB statt über 10 MB. Beim Fallen pulsieren die Produkte leicht, ausser wenn «Bewegung reduzieren» eingestellt ist. Dazu kamen Hintergrund, Korb, Zettel, Bon, Buttons und Icons. Bildgeneratoren liefern oft ein ins Bild gemaltes Schachbrett statt echter Transparenz: Das Skript erkennt und entfernt es, setzt den Bon neu zusammen und zeichnet Buttons dreiteilig, damit die runden Enden nicht verzerrt werden. Damit Handys nach einem Update nicht die alte Version aus dem Cache nehmen, hängt das Abgleich-Skript eine Versionsnummer an die Skripte. Mit Level 2 (Grillabend) und Level 3 (Fondue-Abend) sind alle drei Levels und alle 39 Produkte gezeichnet. Zur Abgabe habe ich den Spielcode aufgeräumt und Reste der alten Korb-Steuerung entfernt; das Spiel verhält sich gleich.
27. **Impressum und Datenschutz:** Eine Website mit Kontaktadresse, Statistik und eingebetteten Filmen braucht beides. Die Texte sind in meinem Ton geschrieben und nennen konkret, welche Dienste beteiligt sind. Die Adresse pflege ich im CMS (Tab «Allgemein»), `render.php` setzt sie für Crawler gleich ein, `main.js` im Browser.
28. **Ruhigeres UI:** Das UX hat gepasst, das Aussehen wirkte aber stellenweise wie eine Vorlage. Darum ist alles weg, was nur nach Technik aussah: das Lade-Log, nummerierte Labels in Versalien, Zahlen vor den Menüpunkten, die Prozentanzeige. Überschriften sind wieder ganz in der Grotesk, die kursive Serif hat eine feste Aufgabe als Legende. «Zeig mal» ist ein Raster in wechselnden Grössen mit Listenansicht, die Projektseite eine Fallstudie mit Steckbrief, der stehen bleibt, und einem Bild beim nächsten Projekt.
29. **Nahtlose Übergänge:** Das angeklickte Vorschaubild wächst ins Keyvisual der Projektseite. Dafür liefert `render.php` das Keyvisual gleich im HTML mit. Im Gegenzug blenden Bilder und Textblöcke beim Scrollen nicht mehr einzeln ein: ein Auftritt pro Seite statt Bewegung überall.
30. **Ein Raster für alles:** Die Seite hatte zwar 12 Spalten, aber nicht überall. Das Overlay zeigte andere Abstände als die Layouts, und Impressum, Disziplinen, Liste und Formular hatten eigene Aufteilungen. Jetzt gibt es ein Raster mit zwei festen Werten, und alles fluchtet auf dieselben Kanten. Sieht man kaum, spürt man aber.
31. **Mehr Bild:** Bis hier trug vor allem die Schrift die Seite. Jetzt füllt beim Überfahren einer Disziplin ein Bild daraus die ganze Zeile statt nur Orange, und auf der Projektseite unterbricht ein Bild über die ganze Breite die Galerie. Ort und Uhrzeit sind aus der Navigation raus, die braucht dort niemand.
32. **Bild in der Schrift:** Im Footer-Namen läuft jetzt ein Loop aus meinen Arbeiten, nur innerhalb der Buchstaben. Ein einziger grosser Moment am Ende jeder Seite.
33. **Pfeile statt Emojis:** Das Zeichen «↗» hinter Links nach aussen zeigten iPhones als buntes Emoji. Jetzt sind diese Pfeile und «Nach oben» kleine, gezeichnete Pfeile (SVG), die überall gleich aussehen und die Farbe des Textes übernehmen.
34. **CMS zum Anschauen:** Meine Dozierenden wollten sehen, wie das Backend aufgebaut ist. Mein Passwort weitergeben kam nicht in Frage. Darum gibt es jetzt ein zweites Passwort, das alles zeigt und nichts ändern kann. Die Kunden-Galerien bleiben dabei anonym, die gehören nicht mir allein.
35. **Sicherheits-Check:** Die ganze Seite einmal mit einer Checkliste für PHP-Websites durchgegangen (Login, CSRF, Uploads, Ausgaben, Header, Git-Historie, Deploy) und live geprüft, ob gesperrte Dateien wirklich gesperrt sind. Gefunden habe ich nur Kleinigkeiten: Die Sitzung lief 8 Stunden statt 2, Abmelden liess das Cookie liegen, und der Server hätte beim Holen von Film-Vorschaubildern auch Weiterleitungen auf andere Protokolle gefolgt.

---

## Schwierigkeiten

**Lokal vs. online.** Mein erstes CMS lief nur auf meinem Rechner und nur in Chromium. Für die Pflege von unterwegs musste ich auf Server-Code umsteigen und klären, wo welche Daten liegen, damit sich Git und CMS nicht gegenseitig überschreiben.

**Die SVG-Lücke.** Meine erste Upload-Prüfung nahm alles an, was «irgendein Bild» war. Eine SVG-Datei mit Script, getarnt als `.jpg`, wäre auf meiner Domain ausgeführt worden. Gefunden habe ich das erst, als ich den Angriff gezielt nachgestellt habe. Seither gibt es eine feste Liste erlaubter Typen und eine Auslieferung mit Sandbox.

**Content-Security-Policy.** Eine strenge CSP verbietet Inline-Scripts und fremde Script-Server. Ich musste Scripts auslagern, GSAP und Lenis lokal einbinden und danach jede Seite prüfen, ob etwas blockiert wird.

**Der erste Deploy.** Der Upload landete im FTP-Startordner statt im Website-Ordner. Auf demselben Hosting läuft eine zweite Website, also musste ich beim Aufräumen genau darauf achten, nur meine eigenen Dateien zu löschen.

**Daten-Umstellung während des Deploys.** Die Umstellung startete, als jemand die Seite aufrief, während der Upload noch lief. Für einige Sekunden waren die Daten halb umgestellt. Seither wartet sie, bis alle Dateien da sind.

**Grenzen von Webhosting.** Es gibt kein `ffmpeg`. Video-Standbilder erzeugt deshalb der Browser beim Upload, und die Upload-Limits meldet der Server dem CMS selbst.

**Google und JavaScript.** Die Inhalte kommen per JavaScript aus der API. Eine zu strenge `robots.txt` hätte die Seite für Google leer gemacht. Und die Projekt-Adressen müssen in PHP (Sitemap) und JavaScript exakt gleich berechnet werden, auch bei Umlauten.

**KI-Suchen sehen kein JavaScript.** Google kam mit meiner Seite klar, KI-Crawler und Link-Vorschauen sahen aber nur leere Hüllen mit dem Titel «Projekt». Statt die ganze Seite umzubauen, füllt jetzt `render.php` die bestehenden HTML-Dateien vor. Heikel daran: Läuft sie für alle Seiten, darf sie nie abstürzen. Darum fällt sie bei jedem Fehler auf die normale Datei zurück, und die Adresse im Canonical kommt fest aus dem Code, nicht aus der Anfrage. Sonst könnte jemand eine fremde Domain unterschieben.

**Loops, die still verschwanden.** Der erste Loop-Import ignorierte MOV-Dateien ohne Meldung. Heute prüft das CMS vorher, ob der Browser das Video abspielen kann, und sagt klar, wenn nicht. Die Lehre: Nie etwas still verwerfen.

**Seitlich verschiebbar am Handy.** Eine einzige Überschrift mit fester Mindestgrösse war breiter als der Bildschirm. Gefunden habe ich sie, indem ich jede Seite in 375 px Breite nach überstehenden Elementen durchsucht habe.

**Aus einem Film werden viele.** Online liegen Projekte mit einem einzelnen Feld `video`. Statt die Live-Daten umzubauen, liest die Website beide Formen, und das CMS macht beim nächsten Speichern daraus eine Liste. So geht beim Deploy nichts verloren, und es braucht keine eigene Daten-Umstellung.

**Textlinks ohne HTML.** In der Beschreibung darf kein HTML stehen, sonst könnte jemand Script einschleusen. Darum escapt die Website zuerst den ganzen Text und wandelt danach nur das Muster `[Wort](https://…)` in einen Link um. `javascript:`-Links und HTML bleiben so harmloser Text.

**Entwürfe, die nicht durchsickern.** Ausblenden per JavaScript wäre nur Fassade gewesen: Die Daten hätte trotzdem jeder abrufen können, sogar direkt als `content/data.json`. Darum filtert der Server, und die Rohdatei ist gesperrt. Damit die Projektadressen nicht springen, wenn ich etwas aus- oder einblende, berechnet der Server sie über alle Projekte.

**Loops, die beim Antippen stoppten.** Am Handy liefen die Videos im Slider nur, solange ich ihn nicht berührte. Der Grund: Antippen und Wischen lösen dieselben Ereignisse aus wie das Verlassen mit der Maus, und die Hover-Logik hielt das Video an. Jetzt hört sie nur noch auf die Maus.

**Umlaute mit abgeschnittenen Punkten.** Die grossen Titel fliegen Buchstabe für Buchstabe ein, jeder in einer eigenen Maske. Die war oben zu knapp: Ein «Ä» reicht bis 0,95 Schriftgrössen über die Grundlinie, die Maske nur bis 0,82. Die Punkte schwebten abgehackt über dem Buchstaben. Jetzt hat die Maske oben mehr Platz, ein negativer Rand gleicht das aus, und die Buchstaben starten tiefer, damit vor dem Einfliegen nichts herausblitzt. Am Handy hängen Kurzwörter wie «im» am nächsten Wort, und Zeilen mit Umlaut bekommen etwas mehr Abstand.

**Eine Schrift, die nicht einfach auf den Server darf.** Neue Haas Grotesk war als Desktop-Schrift auf meinem Mac installiert. Die Datei erlaubt aber keine Einbettung, und in einem öffentlichen Repository hätte sie jeder herunterladen können. Die saubere Lösung ist Adobe Fonts: in meinem Creative-Cloud-Abo enthalten, mit Web-Lizenz. Dafür musste die CSP genau zwei Adobe-Adressen erlauben. Beim Umstellen zeigte sich: Inter Tight vertrug viel negative Laufweite, Neue Haas Grotesk nicht. Grosse Wörter klebten aneinander. Darum gibt es jetzt feste Stufen für Gewicht und Laufweite statt einzelner Werte.

**Eigene Adressen, die anderen nichts wegnehmen.** Wer selbst einen Slug wählt, kann versehentlich die Adresse eines anderen Projekts erwischen. Das andere Projekt würde dann still zu «…-2», und alle Links darauf wären kaputt. Darum warnt das CMS schon beim Tippen, und der Server lehnt das Speichern ab. Browser und Server berechnen die Adressen nach genau denselben Regeln, getestet mit Umlauten, Akzenten und doppelten Titeln.

**Kurze Galerie-Adressen ohne `.php`.** `/galerie/hochzeit-mueller` gibt es als Ordner gar nicht, eine Regel in der `.htaccess` leitet intern auf `galerie.php` um. Dabei zeigten plötzlich alle relativen Pfade (Bilder, Scripts, Downloads) ins Leere, weil der Browser sie ab `/galerie/` suchte. Ein `<base href="/">` löst das. Alte Links leiten mit einer einzigen Weiterleitung direkt auf `https://` weiter, nur bei normalen Aufrufen, nie bei der Passworteingabe. Getestet habe ich die Regeln wieder mit einem echten Apache.

**Zählen, ohne zu überwachen.** Ein Besuchszähler braucht eigentlich ein Cookie, um wiederkehrende Personen zu erkennen. Das wollte ich nicht. Die Lösung: ein Code, der nur einen Tag gilt und aus einem Zufallswert entsteht, der jeden Tag neu gewürfelt und danach gelöscht wird. Beim Testen fiel noch auf, dass die eigene Seite als Herkunft auftauchte, weil der Server die Adresse mit Port meldet. Kleinigkeiten, die eine Statistik schnell verfälschen.

**Hochformate, die zu klein erschienen.** In der Galerie stand bei der Handy-Version «1200w», damit der Browser die passende Grösse wählt. Bei einem Hochformat ist diese Version aber nur 900 px breit. Der Browser rechnete das Bild darum kleiner und zeigte es nur auf drei Vierteln der Breite. Jetzt füllt das Bild die Fläche und wird mit `object-fit: contain` eingepasst, die Rechnung spielt keine Rolle mehr.

**Abgeschnittene Unterlängen.** Animierte Titel blenden zeilenweise mit `overflow: hidden` ein. Das «g» der Serifenschrift ragte knapp 2 px über die Kante. Nachgemessen im Browser und mit mehr Platz unten behoben, ohne den Zeilenabstand zu ändern.

**Gesperrt nach vielen Abfragen.** Nach einer Reihe von Deploys mit automatischen Prüfungen war die Seite zweimal einige Minuten nicht erreichbar. Wahrscheinlich hat Infomaniak meinen Anschluss wegen der vielen Abfragen kurz gesperrt. Seither prüfe ich nach einem Deploy einmal, nach etwa einer Minute.

**Sticky ging nicht.** Der Steckbrief der Projektseite sollte beim Scrollen stehen bleiben (`position: sticky`), tat es aber nicht. Schuld war `overflow-x: hidden` auf `body`: Damit wird `body` zu einem eigenen Scroll-Bereich, der nie scrollt, und Sticky klebt dort fest. `overflow-x: clip` schneidet genauso ab, ohne diesen Nebeneffekt.

**Ein Bild, das es noch nicht gibt.** Der Browser fotografiert die neue Seite für den Übergang, sobald sie das erste Mal gezeichnet wird. Mein Keyvisual baute aber erst `main.js` ein, nachdem die Inhalte geladen waren, also zu spät. Das Bild hatte kein Ziel, in das es wachsen konnte. Jetzt setzt `render.php` das Keyvisual schon ins HTML, und der Loader-Vorhang fällt weg, wenn die Seite mit einem Übergang kommt. Das muss vor dem ersten Zeichnen feststehen, darum horcht `theme.js` im `<head>` auf das Ereignis `pagereveal`. Testen liess sich das nur im sichtbaren Browserfenster: Ist eine Seite im Hintergrund, überspringt der Browser jeden Übergang.

**Video in Buchstaben.** Die naheliegende Lösung, `background-clip: text`, nimmt nur Bilder, keine Videos. Und mit Farbmischungen (`mix-blend-mode`) wird entweder der Hintergrund nicht sauber orange oder das Video verfärbt. Gelöst habe ich es mit einem SVG-Zuschnitt: Das Script misst jeden Buchstaben des Namens ab (Position und Grundlinie) und baut daraus einen Pfad aus Text, auf den das Video zugeschnitten wird. Gemessen wird ohne die Animation, sonst wäre der Zuschnitt verschoben, solange die Buchstaben noch einfliegen. Bei jeder Grössenänderung misst es neu.

**Repository für den Dozenten.** Collaborators bekommen bei persönlichen GitHub-Konten automatisch Schreibrechte und könnten so über einen geänderten Workflow die Secrets auslesen. Ein öffentliches Repository ist zum Anschauen sicherer. Dabei hat GitHub einen Push wegen meiner privaten E-Mail in den Commits blockiert. Seither nutze ich die `noreply`-Adresse.

---

## Learnings

- **Code und Inhalte trennen.** Erst dadurch passen Git, automatischer Deploy und Online-CMS zusammen.
- **Statisch hat Grenzen.** Sobald Dateien wirklich geschützt sein sollen, braucht es Server-Code. Ein Passwort in JavaScript ist nur Fassade.
- **Sicherheit testen, nicht annehmen.** Erst das Nachstellen echter Angriffe hat die SVG-Lücke gezeigt. Mehrere Schutzschichten sind besser als eine.
- **Geheimnisse gehören nie in Git.** Darum kann das Repository öffentlich sein.
- **Performance hängt an den Bildern.** `srcset` hat mehr gebracht als jede Code-Optimierung.
- **Weniger ist mehr, auch im Code.** Eine Vorlage statt vier Seiten, eine Funktion statt drei Kopien. Und auf der Seite selbst: weniger Text, mehr Wirkung.
- **Jedes Detail braucht eine Aufgabe.** Nummern, Labels und Terminal-Zeilen sehen nach Gestaltung aus, sagen aber nichts. Ohne sie wirken die Arbeiten grösser.
- **Werte nur einmal festlegen.** Solange derselbe Abstand an sechs Stellen einzeln im CSS steht, laufen die Stellen irgendwann auseinander. Ein gemeinsamer Wert hält das Raster zusammen.
- **Ton ist Gestaltung.** Ein einheitlicher Ton bis in die Fehlermeldungen macht die Seite so stimmig wie Farbe und Schrift.
- **Gefunden werden heisst heute auch: von KI gelesen werden.** Was nur im Browser entsteht, existiert für viele Crawler nicht. Inhalte gehören ins HTML, das der Server schickt.
- **Live prüfen, aber mit Mass.** Manche Fehler zeigten sich erst online. Zu viele Abfragen schaden aber auch.
- **Kleine Schritte, klare Commits.** So weiss ich bei jedem Problem, woher es kommt.

---

## Arbeitsweise

Ich habe das Projekt mit **Claude Code** (KI-Assistent von Anthropic) als Pair-Programming-Partner entwickelt. Ziele, Gestaltung, Inhalte und Entscheidungen kamen von mir, bei Umsetzung, Code-Review, Sicherheitsprüfung und Tests hat mich die KI unterstützt. Sie hat mich schneller gemacht und mir Dinge wie CSP, CSRF oder `srcset` erklärt. Geprüft habe ich jede Änderung selbst, lokal und live.

Ablauf pro Schritt: lokal umsetzen und im Browser testen, committen, auf `main` pushen, live nachkontrollieren.

---

## Lokal arbeiten

```bash
php -S localhost:8000
```

Website unter http://localhost:8000, CMS unter `/admin`. Das lokale CMS-Passwort steht in `api/config.local.php`, die nicht in Git ist. Der PHP-Testserver ignoriert die `.htaccess`, Sperren und Sicherheits-Header greifen also nur auf dem echten Server.

---

## Ressourcen

- GSAP und ScrollTrigger: https://gsap.com/docs/v3/
- Lenis: https://github.com/darkroomengineering/lenis
- MDN (Responsive Images, `color-mix()`, CSP, Range Requests): https://developer.mozilla.org/
- PHP-Handbuch (`password_hash`, Sessions, `finfo`, GD, `ZipArchive`): https://www.php.net/manual/de/
- OWASP Cheat Sheets (File Upload, CSRF, Sessions, XSS): https://cheatsheetseries.owasp.org/
- Google Search Central: https://developers.google.com/search/docs
- schema.org und Open Graph: https://schema.org/, https://ogp.me/
- GitHub Actions und FTP-Deploy-Action: https://docs.github.com/actions, https://github.com/SamKirkland/FTP-Deploy-Action
- Infomaniak Hilfe: https://www.infomaniak.com/de/support
- Schriften: Neue Haas Grotesk Display (Adobe Fonts), Instrument Serif und JetBrains Mono (Google Fonts)

---

© 2026 Alessio Rosano. Code für Studienzwecke einsehbar; Bilder und Texte nicht zur Weiterverwendung.
