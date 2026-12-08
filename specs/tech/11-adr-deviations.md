> Copie de « specs-techniques, section 11 » (projet Claude, 29/11/2026). Depuis T-100, ce fichier du dépôt fait foi (D-32).

## 11. Écarts avec les ADR (reportés dans [[decisions-architecture]])
| Écart | ADR | Statut |
|---|---|---|
| Curseur = compteur par utilisateur sous verrou (D-07) | ADR-010 | amendé |
| État de l'import dans le navigateur, serveur sans état (D-08) | ADR-017 | amendé |
| Égalité d'horodatage (D-06) et suppression champ par champ (D-05) | ADR-011 | amendé |
| Origine des opérations ; activité limitée aux actions de l'utilisateur (D-16, D-25) | ADR-020 | amendé |
| Proxy Next.js 16 avec secret et IP du visiteur (D-02, D-26) | ADR-004 | précisé |
| Schéma `app` (D-20) | ADR-006 | précisé |
| Pull sans limitation de débit (D-18) | ADR-009 | précisé |
| Import du socle par tables de travail (D-29) | ADR-013 | amendé |
| Recette stable sur la branche `staging` (D-28), domaines `vercel.app` (D-37) | ADR-025 | amendé |
| `packages/db`, import du socle dans `apps/jobs` (D-30) | ADR-027 | précisé |
| Traçabilité stricte par tâche, praticable (D-31) | ADR-026 | amendé (1.3, 1.4) |
| Dépôt créé par T-100, tous les docs + `design/` copiés (D-32) | ADR-026 | précisé |
| Wikidata en « Plus tard » (D-33) | ADR-014, ADR-015 | amendé |
| IDF des tags manga (D-35) | ADR-019 | précisé |
| RLS sur `works` pour l'API | ADR-005 | précisé |
| Classement adulte du socle figé dans une liste, sans appel MAL à l'import ; reclassement complet (D-39) | ADR-018 | amendé |
| Rejet des réponses MangaDex `pornographic` par l'adaptateur (D-40) | ADR-018 | précisé |
| API publique Jikan arrêtée le 01/10/2026 : contrat Jikan v4, instance Tenrai API, sans secours (V-08) | ADR-014, ADR-015, ADR-029 | traité (V-08, ADR-029) |
| Couvertures MangaDex servies par une route relais signée du front, mise en cache au CDN de Vercel ; chargement direct conservé pour les autres images (D-45, V-07) | ADR-018 | amendé |
| Manga : recherche par titre triée par pertinence avant la vérification de `links.mal` (V-07) | ADR-017 | précisé |
| Couverture des manga stockée par nom de fichier MangaDex, pas par URL (D-45, V-07) | ADR-015 | précisé |
| Correspondance anime → TMDB : table dédiée ; Wikidata, puis Anime-Lists, lu directement et sans licence, aux conditions de V-03 § 14 et § 15, puis recherche (D-41) | ADR-017, ADR-016 | amendé |
| Wikidata au MVP pour la seule correspondance anime → TMDB (D-33 amendé) | ADR-014 | amendé |
| Cache TMDB : 6 mois au plus (conditions de l'API, V-03), identifiants et numéros de saison tirés de l'API compris, purge quotidienne (V-09, 2.4, 8.2) | ADR-015 | amendé |
| Flux OAuth Discord : détails de l'échange, jetons jetés, pseudo recopié, PKCE à vérifier, retrait d'autorisation sans effet (V-09) | ADR-007 | précisé |
| Pooler en mode transaction : `prepare: false` vérifié, `max_pipeline: 1` ajouté, postgres.js 4.2.x (D-42, V-04) | ADR-012 | amendé |
| TLS exigé (« Enforce SSL » et `ssl: 'require'`), CI par le pooler en mode session (D-42, V-04) | ADR-005 | amendé |
| Sentry navigateur : `dataCollection` à la place de `sendDefaultPii`, sessions et tracing retirés, nettoyage de l'IP et de la géolocalisation côté Sentry (D-43, V-05) | ADR-024 | amendé |
| Upstash à Francfort (Paris indisponible), Vercel et Supabase restent à Paris (D-01, V-06) | ADR-022 | amendé |
| Upstash : base créée directement, éviction activée, quota relevé, leviers d'économie de commandes, transit par `global-latency.upstash.io` (D-44, V-06) | ADR-009 | amendé |
| Identifiants de code en anglais (glossaire 0.2) | ADR-028 | nouveau |
| Tokens `status-repeating` (D-19) et `brand-*` (D-27) | [[design-front]] | appliqués dans le design system |
| Jobs rangés sous `apps/jobs/src/<job>/`, règles de 6.2 détaillées (Redis, clients HTTP, imports de type, modules Node), appels globaux interdits par ESLint dans le code pur (T-102) | ADR-027 | précisé |
