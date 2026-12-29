function readEntries(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  return new Promise((resolve, reject) => reader.readEntries(resolve, reject))
}

async function filesFrom(entry: FileSystemEntry): Promise<File[]> {
  if (entry.isFile) {
    return [
      await new Promise<File>((resolve, reject) =>
        (entry as FileSystemFileEntry).file(resolve, reject),
      ),
    ]
  }
  const reader = (entry as FileSystemDirectoryEntry).createReader()
  const files: File[] = []
  // readEntries devolve no máximo 100 itens por chamada.
  for (let page = await readEntries(reader); page.length > 0; page = await readEntries(reader)) {
    for (const child of page) files.push(...(await filesFrom(child)))
  }
  return files
}

/** Arquivos soltos na página, percorrendo as pastas. */
export async function droppedFiles(data: DataTransfer): Promise<File[]> {
  // As entradas precisam ser lidas antes do primeiro await: depois o navegador esvazia a lista.
  const entries = [...data.items].map((item) => item.webkitGetAsEntry()).filter((e) => e !== null)
  if (entries.length === 0) return [...data.files]
  return (await Promise.all(entries.map(filesFrom))).flat()
}

export function download(fileName: string, bytes: Uint8Array<ArrayBuffer>): void {
  const url = URL.createObjectURL(new Blob([bytes]))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  // O navegador ainda pode estar lendo o blob logo após o clique.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
