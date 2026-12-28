import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { scrapeOfficialHtml } from '../src/acueductoScraperCore.ts'
import { LOCALIDADES } from '../src/localidades.ts'

const sourceUrl = 'https://www.acueducto.com.co/wps/portal/EAB2/Home/atencion-al-usuario/programacion_cortes'
const outputPath = 'public/outages.json'
const localidades = LOCALIDADES
const attempts = 3

const fetchBulletin = async () => {
  let lastError
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(sourceUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'es-CO,es;q=0.9',
        },
        signal: AbortSignal.timeout(30_000),
      })
      if (!response.ok) throw new Error(`Acueducto respondió ${response.status} ${response.statusText}`)
      const html = await response.text()
      // Si no aparece la tabla del boletín, probablemente es una página de bloqueo o error.
      if (!/LOCALIDAD/i.test(html)) throw new Error('La respuesta no contiene la tabla de cortes')
      return html
    } catch (error) {
      lastError = error
      const reason = error?.cause ? `${error.message} (${error.cause.code ?? error.cause.message ?? error.cause})` : error?.message
      console.warn(`Intento ${attempt}/${attempts} falló: ${reason}`)
      if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, attempt * 5_000))
    }
  }
  throw lastError
}

let html
try {
  html = await fetchBulletin()
} catch (error) {
  // No tumbar el despliegue: se conserva el último snapshot publicado.
  console.log(`::warning title=Outage snapshot not updated::No se pudo leer el boletín del Acueducto (${error?.message}). Se conserva ${outputPath}.`)
  process.exit(0)
}

const notices = scrapeOfficialHtml(html, localidades)

const payload = { updatedAt: new Date().toISOString(), notices }
let existing
try {
  existing = JSON.parse(await readFile(outputPath, 'utf8'))
} catch {
  existing = null
}

if (existing && JSON.stringify(existing.notices ?? []) === JSON.stringify(notices)) {
  console.log(`No outage data changes detected. Keeping ${outputPath} unchanged.`)
  process.exit(0)
}

await mkdir('public', { recursive: true })
await writeFile(outputPath, `${JSON.stringify(payload, null, 2)}\n`)
console.log(`Saved ${notices.length} outage notices to ${outputPath}`)
