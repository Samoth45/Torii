#!/usr/bin/env bash
# V-10 : une passe de vérification dans un conteneur propre.
# Usage (dans le conteneur) : bash /src/run-checks.sh <typescript-version|side-by-side> <label>
#   side-by-side : `typescript` = API TypeScript 6 (@typescript/typescript6), `tsc` = TypeScript 7
#   (@typescript/native, alias de typescript@7), comme le proposent l'annonce de TS 7 et Storybook 11.
# /src = ce dossier monté en lecture seule ; /out = dossier de résultats monté en écriture.
set -uo pipefail
TS_VERSION="$1"; LABEL="$2"
OUT="/out/$LABEL"; mkdir -p "$OUT"; : > "$OUT/summary.tsv"

# Copie dans le système de fichiers du conteneur : node_modules ne touche jamais le montage Windows.
mkdir -p /work && tar -C /src --exclude=node_modules --exclude=results --exclude=dist --exclude=.next -cf - . | tar -C /work -xf -
cd /work
if [ "$TS_VERSION" = "side-by-side" ]; then
  sed -i 's|^  typescript: .*|  typescript: npm:@typescript/typescript6@6.0.2|' pnpm-workspace.yaml
  sed -i '/^  typescript: /a\  "@typescript/native": npm:typescript@7.0.2' pnpm-workspace.yaml
  for f in package.json packages/*/package.json apps/*/package.json; do
    node -e 'const fs=require("fs"),f=process.argv[1],p=JSON.parse(fs.readFileSync(f));if(p.devDependencies?.typescript){p.devDependencies["@typescript/native"]="catalog:";fs.writeFileSync(f,JSON.stringify(p,null,2))}' "$f"
  done
else
  sed -i "s/^  typescript: .*/  typescript: ${TS_VERSION}/" pnpm-workspace.yaml
fi
cp pnpm-workspace.yaml "$OUT/pnpm-workspace.effective.yaml"
# Variante Storybook 11 : mêmes sources que packages/ui.
cp -r packages/ui/src packages/ui/probe packages/ui/.storybook packages/ui/tsconfig.json packages/ui/vitest.config.ts packages/ui-sb11/

{
  echo "date: $(date -u +%FT%TZ)"
  echo "label: $LABEL"
  echo "typescript (catalogue): $TS_VERSION"
  echo "node: $(node -v)"
  echo "pnpm: $(pnpm -v)"
  echo "os: $(. /etc/os-release; echo "$PRETTY_NAME") $(uname -m)"
  echo "chromium: $(ls /ms-playwright)"
} | tee "$OUT/env.txt"

# check <id> <commande…> : journalise la sortie complète et le code retour, sans arrêter la passe.
check() {
  local id="$1"; shift
  echo "=== [$LABEL] $id : $*"
  ( "$@" ) > "$OUT/$id.log" 2>&1
  local code=$?
  printf '%s\t%s\t%s\n' "$id" "$code" "$*" >> "$OUT/summary.tsv"
  echo "--- $id exit=$code"; tail -n 25 "$OUT/$id.log"
}

check 00-install pnpm install --no-frozen-lockfile
cp pnpm-lock.yaml "$OUT/pnpm-lock.yaml" 2>/dev/null
check 01-ts-versions bash -c 'for d in . packages/shared apps/api apps/web packages/ui packages/ui-sb11; do (cd $d && printf "%s: " $d && node -p "require(\"typescript/package.json\").version"); done; echo "--- typescript résolu par @nestjs/cli :"; cd apps/api && node -e "const p=require.resolve(\"typescript/package.json\",{paths:[require.resolve(\"@nestjs/cli/package.json\")]});console.log(p, require(p).version)"; echo "--- tsc -v :"; cd /work && pnpm exec tsc -v; echo "--- API typescript chargée par require(\"typescript\") :"; node -p "const t=require(\"typescript\"); t.version + \" createProgram=\" + typeof t.createProgram"'

# 1. Package partagé (compilation tsc + déclarations)
check 10-shared-build pnpm --filter @v10/shared build
# 7. Vitest seul, puis typecheck Vitest (lance tsc)
check 11-vitest-unit pnpm --filter @v10/shared test
check 12-vitest-typecheck pnpm --filter @v10/shared test:typecheck
check 13-vitest-type-error-must-fail bash -c 'echo "import { expectTypeOf, test } from \"vitest\"; test(\"probe\", () => { expectTypeOf<string>().toEqualTypeOf<number>(); });" > packages/shared/src/probe.test-d.ts; pnpm --filter @v10/shared test:typecheck; rc=$?; rm packages/shared/src/probe.test-d.ts; exit $rc'
# 2. typescript-eslint, lint typé
check 20-eslint-typed pnpm --filter @v10/shared lint
# 3. NestJS : builder par défaut (tsc), SWC, SWC + vérification de types, puis démarrage
check 30-nest-build pnpm --filter @v10/api build
check 31-nest-start bash -c 'cd apps/api && (PORT=3001 node dist/main.js & echo $! > /tmp/api.pid) && sleep 4 && curl -sf localhost:3001/entries/health && echo && curl -sf -X POST -H "content-type: application/json" -d "{\"workId\":\"0b3c1f9e-2a4d-4c8e-9f1a-6d2b7e8c9a10\",\"status\":\"current\",\"progress\":3}" localhost:3001/entries/describe; rc=$?; kill $(cat /tmp/api.pid); exit $rc'
check 34-nest-tsc-noemit bash -c 'cd apps/api && pnpm exec tsc -v && pnpm exec tsc --noEmit -p tsconfig.json'
check 32-nest-build-swc pnpm --filter @v10/api build:swc
check 33-nest-build-swc-typecheck pnpm --filter @v10/api build:swc-typecheck
# 4. Next.js : build avec vérification de types
check 40-next-build pnpm --filter @v10/web build
check 42-next-type-error-must-fail bash -c 'cp apps/web/app/page.tsx /tmp/page.tsx && echo "export const v10Probe: number = \"not a number\";" >> apps/web/app/page.tsx; pnpm --filter @v10/web build; rc=$?; cp /tmp/page.tsx apps/web/app/page.tsx; exit $rc'
check 41-web-tsc pnpm --filter @v10/web typecheck
# 5. Storybook 10.6 : typecheck, build (docgen par défaut puis react-docgen-typescript), tests de stories, sonde a11y
check 50-ui-tsc pnpm --filter @v10/ui typecheck
check 51-sb-build-docgen bash -c 'rm -rf packages/ui/storybook-static && pnpm --filter @v10/ui storybook:build'
check 52-sb-docgen-marker bash -c 'grep -rl "V10_DOCGEN_MARKER" packages/ui/storybook-static | head -3 | grep .'
check 53-sb-build-docgen-ts bash -c 'rm -rf packages/ui/storybook-static && DOCGEN=react-docgen-typescript pnpm --filter @v10/ui storybook:build'
check 54-sb-docgen-ts-marker bash -c 'grep -rl "V10_DOCGEN_MARKER" packages/ui/storybook-static | head -3 | grep .'
check 55-sb-vitest pnpm --filter @v10/ui test:stories
check 56-sb-a11y-probe-must-fail env A11Y_PROBE=1 pnpm --filter @v10/ui test:stories
check 57-sb-vitest-docgen-ts env DOCGEN=react-docgen-typescript pnpm --filter @v10/ui test:stories
# 6. dependency-cruiser sur l'espace
check 60-depcruise-info pnpm exec depcruise --info
check 61-depcruise pnpm exec depcruise apps packages --config .dependency-cruiser.cjs --output-type err-long
check 62-depcruise-edges bash -c 'pnpm exec depcruise apps packages --config .dependency-cruiser.cjs --output-type text | grep -E "^(apps|packages)/[^ ]*/(src|app)/" | sed -E "s#node_modules/\.pnpm/[^ ]*/node_modules/##" | sort'
check 63-depcruise-all-edges bash -c 'pnpm exec depcruise apps packages --config .dependency-cruiser.cjs --output-type text | sed -E "s#node_modules/\.pnpm/[^ ]*/node_modules/##" | sort'
# Variante Storybook 11 (information)
check 70-sb11-build-docgen bash -c 'rm -rf packages/ui-sb11/storybook-static && pnpm --filter @v10/ui-sb11 storybook:build'
check 71-sb11-docgen-ts bash -c 'rm -rf packages/ui-sb11/storybook-static && DOCGEN=react-docgen-typescript pnpm --filter @v10/ui-sb11 storybook:build'
check 72-sb11-docgen-ts-marker bash -c 'grep -rl "V10_DOCGEN_MARKER" packages/ui-sb11/storybook-static | head -3 | grep .'
check 73-sb11-vitest pnpm --filter @v10/ui-sb11 test:stories

echo "=== Résumé $LABEL (id, code retour, commande)"; cat "$OUT/summary.tsv"
