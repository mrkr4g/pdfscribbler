import type { PDFPageProxy } from 'pdfjs-dist';
import { degrees, PDFDocument } from 'pdf-lib';
import type { PDFImage } from 'pdf-lib';

import type {
  PlacedStamp,
  StampImage,
} from './pdfTypes';

export interface PageLayout {
  width: number;
  height: number;
  viewport: ReturnType<PDFPageProxy['getViewport']>;
}

export async function exportPages(
  sourcePdfBytes: Uint8Array,
  selection: number | 'all',
  placedStamps: PlacedStamp[],
  stampImages: StampImage[],
  layouts: ReadonlyMap<number, PageLayout>
): Promise<Uint8Array> {
  // Modify an in-memory copy for whole documents to retain bookmarks and forms.
  const sourcePdf = await PDFDocument.load(sourcePdfBytes);
  let outputPdf = sourcePdf;
  if (selection !== 'all') {
    if (!Number.isInteger(selection) || selection < 1 || selection > sourcePdf.getPageCount()) {
      throw new Error(`PDF page ${selection} does not exist.`);
    }
    outputPdf = await PDFDocument.create();
    const [page] = await outputPdf.copyPages(sourcePdf, [selection - 1]);
    outputPdf.addPage(page);
  }

  const stampImagesById =
    new Map<string, StampImage>();

  for (const stampImage of stampImages) {
    stampImagesById.set(
      stampImage.id,
      stampImage
    );
  }

  const embeddedImages =
    new Map<string, PDFImage>();

  for (const stamp of placedStamps) {
    if (
      selection !== 'all' && stamp.pageNumber !== selection
    ) {
      continue;
    }

    const stampImage =
      stampImagesById.get(
        stamp.stampImageId
      );

    if (!stampImage) {
      throw new Error('A placed stamp image is unavailable.');
    }

    let embeddedImage =
      embeddedImages.get(
        stampImage.id
      );

    if (!embeddedImage) {
      const pngBytes =
        await convertImageToPng(
          stampImage.image
        );

      embeddedImage =
        await outputPdf.embedPng(
          pngBytes
        );

      embeddedImages.set(
        stampImage.id,
        embeddedImage
      );
    }

    const layout = layouts.get(stamp.pageNumber);
    if (!layout || !layout.width || !layout.height) {
      throw new Error(`Missing layout for page ${stamp.pageNumber}.`);
    }
    const { viewport, width, height } = layout;
    // PDF.js accounts for rotation and crop offsets. Map the bottom-left
    // corner and edge lengths back from canvas pixels to PDF units.
    const point = (x: number, y: number) =>
      viewport.convertToPdfPoint(x * viewport.width / width, y * viewport.height / height);
    const bottom = stamp.y + stamp.height;
    const [x, y] = point(stamp.x, bottom);
    const [rightX, rightY] = point(stamp.x + stamp.width, bottom);
    const [topX, topY] = point(stamp.x, stamp.y);
    const page = outputPdf.getPage(selection === 'all' ? stamp.pageNumber - 1 : 0);
    page.drawImage(embeddedImage, {
      x, y,
      width: Math.hypot(rightX - x, rightY - y),
      height: Math.hypot(topX - x, topY - y),
      rotate: degrees(viewport.rotation),
    });
  }

  return outputPdf.save();
}

async function convertImageToPng(
  image: HTMLImageElement
): Promise<Uint8Array> {
  if (
    image.naturalWidth <= 0 ||
    image.naturalHeight <= 0
  ) {
    throw new Error(
      'A stamp image has not finished loading.'
    );
  }

  const imageCanvas =
    document.createElement('canvas');

  imageCanvas.width =
    image.naturalWidth;

  imageCanvas.height =
    image.naturalHeight;

  const context =
    imageCanvas.getContext('2d');

  if (!context) {
    throw new Error(
      'Could not create the stamp export canvas.'
    );
  }

  context.drawImage(
    image,
    0,
    0
  );

  const blob =
    await new Promise<Blob>(
      (resolve, reject) => {
        imageCanvas.toBlob(
          result => {
            if (result) {
              resolve(result);
            } else {
              reject(
                new Error(
                  'Could not convert the stamp to PNG.'
                )
              );
            }
          },
          'image/png'
        );
      }
    );

  return new Uint8Array(
    await blob.arrayBuffer()
  );
}