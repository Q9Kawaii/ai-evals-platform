/** Client-side text extraction: the PDF never leaves the browser, only its text does. */

export const MAX_SAMPLE_CHARS = 200_000
const MAX_PAGES = 150

export async function extractPdfText(file: File): Promise<string> {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise
  const parts: string[] = []
  let total = 0
  for (let i = 1; i <= Math.min(doc.numPages, MAX_PAGES) && total < MAX_SAMPLE_CHARS; i++) {
    const page = await doc.getPage(i)
    const content = await page.getTextContent()
    const text = content.items.map((it) => ('str' in it ? it.str : '')).join(' ')
    parts.push(text)
    total += text.length
  }
  await doc.cleanup()
  return parts.join('\n\n').replace(/[ \t]+/g, ' ').trim().slice(0, MAX_SAMPLE_CHARS)
}

export async function readSampleFile(file: File): Promise<string> {
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
  const text = isPdf ? await extractPdfText(file) : (await file.text()).slice(0, MAX_SAMPLE_CHARS)
  if (!text.trim()) throw new Error('No text found. Scanned PDFs (images only) are not supported yet.')
  return text
}
