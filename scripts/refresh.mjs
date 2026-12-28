// Refresco manual del boletín: `npm run refresh`
// Corre el scraper desde tu equipo (IP de Colombia), y si hay cambios en
// public/outages.json hace commit y push; el push dispara el despliegue.
import { execFileSync } from 'node:child_process'

const outputPath = 'public/outages.json'
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...opts })
const capture = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8' }).trim()

const branch = capture('git', ['rev-parse', '--abbrev-ref', 'HEAD'])
if (branch !== 'main') {
  console.error(`✖ Estás en la rama "${branch}". Cámbiate a main antes de refrescar.`)
  process.exit(1)
}

console.log('→ Trayendo últimos cambios de GitHub…')
try {
  run('git', ['pull', '--rebase', '--autostash', 'origin', 'main'])
} catch {
  console.warn('⚠ No se pudo hacer pull (¿sin sesión de GitHub?). Continúo con la copia local.')
}

console.log('→ Leyendo el boletín del Acueducto…')
run('node', ['scripts/update-outages.mjs'])

if (!capture('git', ['status', '--porcelain', '--', outputPath])) {
  console.log('✔ Sin cambios en el boletín. Nada que publicar.')
  process.exit(0)
}

run('git', ['add', outputPath])
run('git', ['commit', '-q', '-m', 'chore: refresh outage snapshot'])
console.log('✔ Commit creado.')

try {
  run('git', ['push', 'origin', 'HEAD:main'])
  console.log('✔ Publicado. GitHub Actions desplegará el sitio en unos minutos.')
} catch {
  console.log('⚠ No se pudo hacer push desde aquí. Haz clic en "Sync Changes" en VS Code para publicar.')
}
