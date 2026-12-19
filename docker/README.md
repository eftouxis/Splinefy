# Splinefy σε δικό σου σέρβερ (Docker + Nginx + Tailscale)

Το container τραβάει τον κώδικα από το GitHub (`main`), τον σερβίρει με Nginx
στη θύρα 8080 και κοιτάει για νέα έκδοση κάθε 2 λεπτά. Ό,τι μπαίνει στο `main`
βγαίνει μόνο του, όπως με το GitHub Pages. Τα δεδομένα μένουν στο OneDrive.

## 1. Εκκίνηση

Χρειάζεσαι Docker με το compose plugin. Στον σέρβερ:

```sh
git clone https://github.com/eftouxis/Splinefy.git
cd Splinefy/docker
docker compose up -d --build
```

Έλεγχος: `curl -I http://127.0.0.1:8080/` πρέπει να δώσει `200`.
Logs: `docker logs -f splinefy` (γράφει «έκδοση … ενεργή» σε κάθε ενημέρωση).

Ρυθμίσεις στο `docker-compose.yml`:
- `INTERVAL`: κάθε πόσα δευτερόλεπτα ψάχνει νέα έκδοση (προεπιλογή 120).
- `BRANCH`: ποιο branch σερβίρει (προεπιλογή `main`).
- `GITHUB_TOKEN`: μόνο αν κάποτε γίνει ιδιωτικό το repo (token με read στο repo).

Αν σε κάθε ενημέρωση του κώδικα στο `docker/` θες νέο image:
`git pull && docker compose up -d --build`. Για τις αλλαγές της εφαρμογής δεν χρειάζεται τίποτα.

## 2. Tailscale (HTTPS)

Το service worker και η εγκατάσταση ως εφαρμογή θέλουν HTTPS. Το δίνει το `tailscale serve`.

1. Στο [admin του Tailscale → DNS](https://login.tailscale.com/admin/dns) άνοιξε **MagicDNS** και **HTTPS Certificates**.
2. Στον σέρβερ (με εγκατεστημένο Tailscale):
   ```sh
   sudo tailscale serve --bg 8080
   tailscale serve status
   ```
3. Η εφαρμογή είναι στο `https://<όνομα-σέρβερ>.<tailnet>.ts.net/` από κάθε συσκευή του tailnet σου
   (κινητό, τάμπλετ, iPhone της Β) με το Tailscale ανοιχτό.

Το compose ανοίγει τη θύρα 8080 μόνο στο `127.0.0.1`, οπότε έξω βγαίνει μόνο μέσω Tailscale.

## 3. Τι αλλάζει αλλού με τη νέα διεύθυνση

- **OneDrive (Microsoft Entra → App registrations → Authentication → Single-page application)**: πρόσθεσε
  redirect URI `https://<όνομα-σέρβερ>.<tailnet>.ts.net/`.
- **Google sign-in (Google Cloud → Credentials → OAuth client)**: πρόσθεσε στα Authorized JavaScript origins
  `https://<όνομα-σέρβερ>.<tailnet>.ts.net`.
- **Android apk**: ανοίγει ακόμα το GitHub Pages· θέλει νέο apk με τη νέα διεύθυνση.
- **receipt-worker** (αν τον χρησιμοποιείς): βάλε `ORIGIN` = τη νέα διεύθυνση.
- Η νέα διεύθυνση είναι άλλο «site» για τον browser: την πρώτη φορά κάνεις ξανά σύνδεση στο OneDrive
  και ξαναβάζεις ό,τι ρυθμίσεις κρατιούνται μόνο στη συσκευή.
