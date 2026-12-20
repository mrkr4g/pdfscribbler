/**
 * This file will automatically be loaded by vite and run in the "renderer" context.
 * To learn more about the differences between the "main" and the "renderer" context in
 * Electron, visit:
 *
 * https://electronjs.org/docs/tutorial/process-model
 *
 * By default, Node.js integration in this file is disabled. When enabling Node.js integration
 * in a renderer process, please be aware of potential security implications. You can read
 * more about security risks here:
 *
 * https://electronjs.org/docs/tutorial/security
 *
 * To enable Node.js integration in this file, open up `main.ts` and enable the `nodeIntegration`
 * flag:
 *
 * ```
 *  // Create the browser window.
 *  mainWindow = new BrowserWindow({
 *    width: 800,
 *    height: 600,
 *    webPreferences: {
 *      nodeIntegration: true
 *    }
 *  });
 * ```
 */

import './index.css';
import { parsePageSelection } from './pdf/pageSelection';
import { loadPdf, getPage, getPageCount, hasDocument } from './pdf/pdfDocument';
import { renderPage } from './pdf/pdfRenderer';
import { createThumbnails } from './pdf/pdfThumbnails';
import { loadStampImage } from './pdf/stampImageLoader';
import {
  createDynamicTextGeneratorStampImage,
  type DynamicTextGeneratorId,
} from './pdf/dynamicTextStamp';
import { exportPages, type PageLayout } from './pdf/pdfExporter';
import {
  addStampImage,
  getSelectedStampImage,
  getSelectedStampImageId,
  getStampImages,
  removeStampImage,
  replaceStampImages,
  restoreSelectedStampImageId,
  selectStampImage,
  setStampPreferredWidthRatio,
} from './pdf/stampLibrary';
import {
  haveDefaultStampsBeenSeeded,
  loadDynamicTextPreferredWidthRatios,
  loadSelectedStampId,
  loadStampLibrary,
  markDefaultStampsSeeded,
  saveDynamicTextPreferredWidthRatios,
  saveSelectedStampId,
  saveStampLibrary,
} from './pdf/stampStorage';
import type { 
  PlacedStamp,
  StampImage
} from './pdf/pdfTypes';

const button = document.getElementById('openPdfButton') as HTMLButtonElement;
const selectedFile = document.getElementById('selectedFile') as HTMLParagraphElement;
const canvas = document.getElementById('pdfCanvas') as HTMLCanvasElement;
const stampCanvas = document.getElementById('stampCanvas') as HTMLCanvasElement;
const thumbnailPanel = document.getElementById('thumbnailPanel') as HTMLDivElement;
const fitWidthButton = document.getElementById('fitWidthButton') as HTMLButtonElement;
const fitHeightButton = document.getElementById('fitHeightButton') as HTMLButtonElement;
const zoomInButton = document.getElementById('zoomInButton') as HTMLButtonElement;
const zoomOutButton = document.getElementById('zoomOutButton') as HTMLButtonElement;
const mainViewer = document.getElementById('mainViewer') as HTMLDivElement;
const loadingIndicator = document.getElementById('loadingIndicator') as HTMLDivElement;
const addStampButton = document.getElementById('addStampButton') as HTMLButtonElement;
const removeStampButton = document.getElementById('removeStampButton') as HTMLButtonElement;
const stampThumbnailRow = document.getElementById('stampThumbnailRow') as HTMLDivElement;
const dynamicTextButtonRow =
  document.getElementById(
    'dynamicTextButtonRow'
  ) as HTMLDivElement;
const freeTextDialog =
  document.getElementById(
    'freeTextDialog'
  ) as HTMLDialogElement;

const freeTextForm =
  document.getElementById(
    'freeTextForm'
  ) as HTMLFormElement;

const freeTextInput =
  document.getElementById(
    'freeTextInput'
  ) as HTMLInputElement;

const freeTextCancelButton =
  document.getElementById(
    'freeTextCancelButton'
  ) as HTMLButtonElement;
const restoredStamps: StampImage[] = [];
const savePageButton = document.getElementById('savePageButton') as HTMLButtonElement;
const saveEncryptedButton = document.getElementById('saveEncryptedButton') as HTMLButtonElement;
const encryptDialog = document.getElementById('encryptDialog') as HTMLDialogElement;
const encryptForm = document.getElementById('encryptForm') as HTMLFormElement;
const pdfPassword = document.getElementById('pdfPassword') as HTMLInputElement;
const pdfConfirm = document.getElementById('pdfConfirm') as HTMLInputElement;
const encryptError = document.getElementById('encryptError') as HTMLElement;
const saveSelectedButton = document.getElementById('saveSelectedButton') as HTMLButtonElement;
const selectionDialog = document.getElementById('selectionDialog') as HTMLDialogElement;
const selectionForm = document.getElementById('selectionForm') as HTMLFormElement;
const selectedPages = document.getElementById('selectedPages') as HTMLInputElement;
const selectionError = document.getElementById('selectionError') as HTMLElement;
const encryptedPages = document.getElementById('encryptedPages') as HTMLInputElement;
const encryptedRange = document.getElementById('encryptedRange') as HTMLElement;
const saveAllPagesButton = document.getElementById('saveAllPagesButton') as HTMLButtonElement;
const pageLayouts = new Map<number, PageLayout>();
const saveAndCloseButton =
  document.getElementById(
    'saveAndCloseButton'
  ) as HTMLButtonElement;
const saveStatus = document.getElementById('saveStatus') as HTMLAnchorElement;

let currentPageNumber = 1;
let currentPdfFilePath: string | null = null;
let savedPdfFilePath: string | null = null;
let placedStamp: PlacedStamp | null = null;
const placedStamps: PlacedStamp[] = [];
const detachedStampImages = new Map<string, StampImage>();
const generatedStampImages = new Map<string, StampImage>();
const generatedStampGeneratorIds =
  new Map<
    string,
    DynamicTextGeneratorId
  >();
const dynamicTextPreferredWidthRatios =
  loadDynamicTextPreferredWidthRatios();
let selectedThumbnail: HTMLCanvasElement | null = null;
let fitMode: FitMode = 'width';
let isDraggingStamp = false;
let isPlacedStampSelected = false;
let dragOffsetX = 0;
let dragOffsetY = 0;
//add a visible selection border and one working resize handle in the lower-right corner
let isResizingStamp = false;
let resizeStartX = 0;
let resizeStartY = 0;
let resizeStartWidth = 0;
let resizeStartHeight = 0;
//We only need to store the starting pointer position and starting stamp dimensions.

//listener for making selected file a clickable link
saveStatus.addEventListener(
  'click',
  async event => {
    event.preventDefault();

    if (!savedPdfFilePath) {
      return;
    }

    try {
      await window.pdfscribbler.openLocalFile(
        savedPdfFilePath
      );
    } catch (error) {
      console.error(
        'Could not open the saved PDF:',
        error
      );
    }
  }
);

const resizeHandleSize = 12;
const minimumStampWidthRatio = 0.01;

type FitMode = 'width' | 'height' | 'custom';

const minimumPdfZoomScale = 0.25;
const maximumPdfZoomScale = 4;
const pdfZoomStepFactor = 1.2;

let customPdfZoomScale = 1;
let lastRenderPdfScale = 1;

let selectedDynamicTextGeneratorId:
  DynamicTextGeneratorId | null =
    null;
let selectedFreeTextValue =
'';

    const dynamicTextGeneratorOptions:
    Array<{
      id: DynamicTextGeneratorId;
      label: string;
      title: string;
    }> = [
      {
        id: 'date',
        label: 'DATE',
        title:
          "Place today's date as MM/DD/YYYY",
      },
      {
        id: 'time',
        label: 'TIME',
        title:
          'Place the current time as h:mm AM/PM',
      },
      {
        id: 'datetime',
        label: 'DATE\nTIME',
        title:
          'Place the current date and time',
      },
      {
        id: 'freeText',
        label: 'FREE\nTEXT',
        title:
          'Enter handwritten text to place',
      },
    ];

    function openFreeTextDialog():
    void {
    freeTextInput.value =
      selectedFreeTextValue;
  
    freeTextInput.setCustomValidity(
      ''
    );
  
    if (!freeTextDialog.open) {
      freeTextDialog.showModal();
    }
  
    window.setTimeout(
      () => {
        freeTextInput.focus();
        freeTextInput.select();
      },
      0
    );
  }

  freeTextForm.addEventListener(
    'submit',
    event => {
      event.preventDefault();
  
      const enteredText =
        freeTextInput.value.trim();
  
      if (!enteredText) {
        freeTextInput.setCustomValidity(
          'Enter text to place.'
        );
  
        freeTextInput.reportValidity();
        return;
      }
  
      selectedFreeTextValue =
        enteredText;
  
      selectedDynamicTextGeneratorId =
        'freeText';
  
      freeTextInput.setCustomValidity(
        ''
      );
  
      freeTextDialog.close();
  
      renderStampThumbnails();
    }
  );

  freeTextInput.addEventListener(
    'input',
    () => {
      freeTextInput.setCustomValidity(
        ''
      );
    }
  );

  freeTextCancelButton
  .addEventListener(
    'click',
    () => {
      freeTextInput
        .setCustomValidity(
          ''
        );

      freeTextDialog.close();
    }
  );

//new version of open pdf button listener
//button click event listener for opening pdf button
button.addEventListener(
  'click',
  async () => {
    const file =
      await window.pdfscribbler
        .openPdf();

    if (!file) {
      selectedFile.textContent =
        'No file selected.';

      return;
    }

    await openPdfFile(
      file
    );
  }
);

//Listen for a PDF opened through Windows.
window.pdfscribbler
  .onOpenPdfFromWindows(
    filePath => {
      void openPdfFile(
        filePath
      );
    }
  );

//Load a PDF regardless of whether it came from
//the Open PDF button or from Windows.
async function openPdfFile(
  filePath: string
): Promise<void> {
  loadingIndicator.hidden =
    false;

  button.disabled = true;
  fitWidthButton.disabled =
    true;
  fitHeightButton.disabled =
    true;
  zoomInButton.disabled =
    true;
  zoomOutButton.disabled =
    true;
  if (encryptDialog.open) encryptDialog.close();
  saveEncryptedButton.disabled = true;
  if (selectionDialog.open) selectionDialog.close();
  saveSelectedButton.disabled = true;
  saveAllPagesButton.disabled = true;
  savePageButton.disabled = true;
  saveAndCloseButton.disabled =
    true;

  selectedFile.textContent =
    `Loading: ${filePath}`;

  try {
    await loadPdf(
      filePath
    );

    currentPdfFilePath =
      filePath;

    savedPdfFilePath = null;
    saveStatus.textContent = '';
    saveStatus.removeAttribute(
      'title'
    );

    // Clear stamps belonging to the previous document.
    placedStamps.length = 0;
    pageLayouts.clear();
    detachedStampImages.clear();
    generatedStampImages.clear();
    generatedStampGeneratorIds.clear();
    placedStamp = null;

    isPlacedStampSelected =
      false;
    isDraggingStamp = false;
    isResizingStamp = false;

    stampCanvas.style.cursor =
      'crosshair';

    currentPageNumber = 1;
    fitMode = 'width';
    customPdfZoomScale = 1;
    lastRenderPdfScale = 1;

    const thumbnails =
      await createThumbnails();

    thumbnailPanel.replaceChildren(
      ...thumbnails
    );

    thumbnails[0].classList.add(
      'selected'
    );

    selectedThumbnail =
      thumbnails[0];

    thumbnails.forEach(
      thumbnail => {
        thumbnail.addEventListener(
          'click',
          async () => {
            const pageNumber =
              Number(
                thumbnail.dataset
                  .pageNumber
              );

            currentPageNumber =
              pageNumber;

            if (selectedThumbnail) {
              selectedThumbnail
                .classList.remove(
                  'selected'
                );
            }

            thumbnail.classList.add(
              'selected'
            );

            selectedThumbnail =
              thumbnail;

            await renderPdf();
          }
        );
      }
    );

    await renderPdf();

    selectedFile.textContent =
      filePath;

    fitWidthButton.disabled =
      false;
    fitHeightButton.disabled =
      false;
    updateZoomButtonState();
    saveEncryptedButton.disabled = false;
    saveSelectedButton.disabled = false;
    saveAllPagesButton.disabled = false;
    savePageButton.disabled = false;
    saveAndCloseButton.disabled =
      false;
  } catch (error) {
    console.error(
      'Could not load the selected PDF:',
      error
    );

    currentPdfFilePath =
      null;

    selectedFile.textContent =
      'The PDF could not be loaded.';
  } finally {
    loadingIndicator.hidden =
      true;

    button.disabled =
      false;
  }
}
//close of new version of open pdf button listener

//buttons to fit page to width and height of viewport
fitWidthButton.addEventListener('click', async () => {
  fitMode = 'width';
  await renderPdf();
});

fitHeightButton.addEventListener('click', async () => {
  fitMode = 'height';
  await renderPdf();
});

zoomInButton.addEventListener('click', async () => {
  if (!hasDocument()) {
    return;
  }

  const newScale = Math.min(
    lastRenderPdfScale * pdfZoomStepFactor,
    maximumPdfZoomScale
  );

  customPdfZoomScale = newScale;
  fitMode = 'custom';

  await renderPdf({ preserveScrollCenter: true });
});

zoomOutButton.addEventListener('click', async () => {
  if (!hasDocument()) {
    return;
  }

  const newScale = Math.max(
    lastRenderPdfScale / pdfZoomStepFactor,
    minimumPdfZoomScale
  );

  customPdfZoomScale = newScale;
  fitMode = 'custom';

  await renderPdf({ preserveScrollCenter: true });
});

function updateZoomButtonState(): void {
  if (!hasDocument()) {
    zoomInButton.disabled = true;
    zoomOutButton.disabled = true;
    return;
  }

  zoomOutButton.disabled =
    lastRenderPdfScale <= minimumPdfZoomScale;
  zoomInButton.disabled =
    lastRenderPdfScale >= maximumPdfZoomScale;
}

savePageButton.addEventListener('click', () => void savePages('current'));
saveAllPagesButton.addEventListener('click', () => void savePages('all'));
saveAndCloseButton.addEventListener('click', () => void savePages('close'));

function readSelection(input: HTMLInputElement, error: HTMLElement): number[] | undefined {
  try {
    return parsePageSelection(input.value, getPageCount());
  } catch (problem) {
    error.textContent = problem instanceof Error ? problem.message : String(problem);
    input.focus();
    return undefined;
  }
}

function showPageHint(id: string): void {
  const hint = document.getElementById(id);
  if (hint) hint.textContent = `Choose pages 1–${getPageCount()}. Each page is saved once, in document order.`;
}

saveSelectedButton.addEventListener('click', () => {
  showPageHint('selectionHint');
  selectionDialog.showModal();
});
const cancelSelection = document.getElementById('cancelSelection') as HTMLButtonElement;
cancelSelection.addEventListener('click', () => selectionDialog.close());
selectionDialog.addEventListener('close', () => {
  selectionForm.reset();
  selectionError.textContent = '';
});
selectionForm.addEventListener('input', () => { selectionError.textContent = ''; });
selectionForm.addEventListener('submit', event => {
  event.preventDefault();
  const pages = readSelection(selectedPages, selectionError);
  if (!pages) return;
  selectionDialog.close();
  void savePages(pages);
});

saveEncryptedButton.addEventListener('click', () => {
  showPageHint('encryptedHint');
  encryptDialog.showModal();
});
encryptForm.addEventListener('change', event => {
  if (!(event.target instanceof HTMLInputElement) || event.target.name !== 'scope') return;
  const selecting = event.target.value === 'selected';
  encryptedRange.hidden = !selecting;
  encryptedPages.disabled = !selecting;
  if (selecting) encryptedPages.focus();
});
const cancelEncrypt = document.getElementById('cancelEncrypt') as HTMLButtonElement;
cancelEncrypt.addEventListener('click', () => encryptDialog.close());
encryptDialog.addEventListener('close', () => {
  encryptForm.reset();
  encryptedRange.hidden = true;
  encryptedPages.disabled = true;
  encryptError.textContent = '';
});
encryptForm.addEventListener('input', () => { encryptError.textContent = ''; });
encryptForm.addEventListener('submit', event => {
  event.preventDefault();
  const password = pdfPassword.value;
  if (!password.trim() || new TextEncoder().encode(password).length > 127) {
    encryptError.textContent = 'Enter a nonblank password of up to 127 UTF-8 bytes.';
    pdfPassword.focus();
    return;
  }
  if (password !== pdfConfirm.value) {
    encryptError.textContent = 'Passwords do not match. Enter the same password twice.';
    pdfConfirm.select();
    return;
  }
  const scope = new FormData(encryptForm).get('scope');
  const mode = scope === 'selected' ? readSelection(encryptedPages, encryptError)
    : scope === 'all' ? 'all' : 'current';
  if (!mode) return;
  encryptDialog.close();
  void savePages(mode, password);
});

async function savePages(mode: 'current' | 'all' | 'close' | number[], password?: string): Promise<void> {
  if (!currentPdfFilePath || !hasDocument()) return;

  const sourceFilePath = currentPdfFilePath;
  const pageNumber = currentPageNumber;
  const selection = mode === 'current' || mode === 'close' ? pageNumber : mode;
  const stamps = placedStamps.map(stamp => ({ ...stamp }));
  const images = getRenderableStampImages();
  const layouts = new Map(pageLayouts);
  const buttons = [savePageButton, saveSelectedButton, saveAllPagesButton, saveAndCloseButton, saveEncryptedButton];
  for (const button of buttons) button.disabled = true;
  savedPdfFilePath = null;
  saveStatus.removeAttribute('title');
  saveStatus.textContent = 'Preparing PDF...';

  let saveStage =
    'reading the source PDF';
  
  try {
    const sourcePdfData =
      await window.pdfscribbler.readPdf(
        sourceFilePath
      );

    const sourcePdfBytes =
      new Uint8Array(
        sourcePdfData
      );

    saveStage = Array.isArray(mode) ? 'exporting selected pages' :
      mode === 'all' ? 'exporting all pages' : 'exporting the current page';
    const outputPdfBytes = await exportPages(
      sourcePdfBytes, selection, stamps, images, layouts
    );

    saveStage = password !== undefined ? 'saving the encrypted PDF' : mode === 'close' ? 'writing the PDF directly' : 'opening the Save As dialog';
    saveStatus.textContent = mode === 'close' ? 'Saving...' : 'Choose Save Location...';
    const savedFilePath = mode === 'close'
      ? await window.pdfscribbler.savePdfDirect(outputPdfBytes, sourceFilePath, pageNumber)
      : await window.pdfscribbler.savePdf(outputPdfBytes, sourceFilePath,
          Array.isArray(selection) ? 'selected' : selection, password);

    if (!savedFilePath) {
      savedPdfFilePath = null;

      saveStatus.textContent =
        'Save canceled.';

      saveStatus.removeAttribute(
        'title'
      );

      return;
    }

    if (mode === 'close') {
      window.pdfscribbler.closeApp();
      return;
    }

    savedPdfFilePath =
      savedFilePath;

    saveStatus.textContent =
      `Saved: ${savedFilePath}`;

    saveStatus.title =
      'Open the saved PDF';
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Could not save while ${saveStage}:`, error);
    saveStatus.textContent = `Save failed while ${saveStage}: ${message}`;
  } finally {
    for (const button of buttons) button.disabled = !hasDocument();
  }
}

type RenderPdfOptions = {
  preserveScrollCenter?: boolean;
};

//render the selected pdf page
async function renderPdf(
  options: RenderPdfOptions = {}
): Promise<void> {
  if (!hasDocument()) {
    return;
  }

  let scrollCenterRatioX: number | null = null;
  let scrollCenterRatioY: number | null = null;

  if (options.preserveScrollCenter) {
    const scrollWidth = mainViewer.scrollWidth;
    const scrollHeight = mainViewer.scrollHeight;

    if (scrollWidth > 0 && scrollHeight > 0) {
      scrollCenterRatioX =
        (mainViewer.scrollLeft +
          mainViewer.clientWidth / 2) /
        scrollWidth;

      scrollCenterRatioY =
        (mainViewer.scrollTop +
          mainViewer.clientHeight / 2) /
        scrollHeight;
    }
  }

  const pageNumber = currentPageNumber;
  const previous = pageLayouts.get(pageNumber);
  const page = await getPage(pageNumber);
  const unscaledViewport = page.getViewport({ scale: 1 });
  const horizontalPadding = 20;
  const verticalPadding = 20;
  const availableWidth =
    mainViewer.clientWidth - horizontalPadding;
  const availableHeight =
    mainViewer.clientHeight - verticalPadding;
  let scale: number;
  if (fitMode === 'height') {
    scale = availableHeight / unscaledViewport.height;
  } else if (fitMode === 'custom') {
    scale = customPdfZoomScale;
  } else {
    scale = availableWidth / unscaledViewport.width;
  }
  // Prevent invalid or extremely tiny scales if the viewer has not
  // finished laying out yet.
  scale = Math.max(scale, 0.1);
  scale = Math.min(
    scale,
    maximumPdfZoomScale
  );
  lastRenderPdfScale = scale;
  if (fitMode === 'custom') {
    customPdfZoomScale = scale;
  }
  await renderPage(page, canvas, scale);
  stampCanvas.width = canvas.width;
  stampCanvas.height = canvas.height;

  // Each page's stamps are stored in pixels from its most recent render.
  const { width, height } = stampCanvas;
  if (previous && previous.width && previous.height) {
    for (const stamp of placedStamps) {
      if (stamp.pageNumber !== pageNumber) continue;
      stamp.x *= width / previous.width;
      stamp.width *= width / previous.width;
      stamp.y *= height / previous.height;
      stamp.height *= height / previous.height;
    }
  }
  pageLayouts.set(pageNumber, { width, height, viewport: unscaledViewport });
  renderPlacedStamp();

  if (
    scrollCenterRatioX !== null &&
    scrollCenterRatioY !== null
  ) {
    mainViewer.scrollLeft =
      scrollCenterRatioX *
        mainViewer.scrollWidth -
      mainViewer.clientWidth / 2;

    mainViewer.scrollTop =
      scrollCenterRatioY *
        mainViewer.scrollHeight -
      mainViewer.clientHeight / 2;
  }

  updateZoomButtonState();
}

//helper for renderable images, this keeps used stamps on a page if they are deleted from the stamp library
function getRenderableStampImages():
  StampImage[] {
  return [
    ...getStampImages(),
    ...detachedStampImages.values(),
    ...generatedStampImages.values(),
  ];
}

//This clears the transparent overlay and redraws the placed stamp.
function renderPlacedStamp(): void {
  const context = stampCanvas.getContext('2d');

  if (!context) {
    throw new Error(
      'Could not get stamp canvas context.'
    );
  }

  context.clearRect(
    0,
    0,
    stampCanvas.width,
    stampCanvas.height
  );

const stampsOnCurrentPage =
  placedStamps.filter(
    stamp =>
      stamp.pageNumber ===
      currentPageNumber
  );

  const renderableStampImages =
  getRenderableStampImages();

for (
  const stamp of stampsOnCurrentPage
) {
  const stampImage =
    renderableStampImages.find(
      image =>
        image.id ===
        stamp.stampImageId
    );

  if (!stampImage) {
    continue;
  }

  context.drawImage(
    stampImage.image,
    stamp.x,
    stamp.y,
    stamp.width,
    stamp.height
  );
}

if (
  !placedStamp ||
  placedStamp.pageNumber !==
    currentPageNumber
) {
  return;
}

  if (!isPlacedStampSelected) {
    return;
  }

  context.save();

context.strokeStyle = 'blue';
context.lineWidth = 2;
context.setLineDash([6, 4]);

context.strokeRect(
  placedStamp.x,
  placedStamp.y,
  placedStamp.width,
  placedStamp.height
);

context.setLineDash([]);

context.fillStyle = 'white';
context.strokeStyle = 'blue';
context.lineWidth = 2;

const handleX =
  placedStamp.x +
  placedStamp.width -
  resizeHandleSize / 2;

const handleY =
  placedStamp.y +
  placedStamp.height -
  resizeHandleSize / 2;

context.fillRect(
  handleX,
  handleY,
  resizeHandleSize,
  resizeHandleSize
);

context.strokeRect(
  handleX,
  handleY,
  resizeHandleSize,
  resizeHandleSize
);

context.restore();
}

//pointer down event listener
stampCanvas.addEventListener(
  'pointerdown',
  async event => {
    if (!hasDocument()) {
      return;
    }

    const point =
      getStampCanvasPoint(event);
    
      if (
        placedStamp &&
        isPointInsideResizeHandle(
          point.x,
          point.y
        )
      ) {
        isResizingStamp = true;
      
        resizeStartX = point.x;
        resizeStartY = point.y;
      
        resizeStartWidth =
          placedStamp.width;
      
        resizeStartHeight =
          placedStamp.height;
      
        stampCanvas.setPointerCapture(
          event.pointerId
        );
      
        stampCanvas.style.cursor =
          'nwse-resize';
      
        return;
      }
//is the pointer inside an already placed stamp?
const clickedStamp =
findPlacedStampAtPoint(
  point.x,
  point.y
);

if (clickedStamp) {
if (
  placedStamp !== clickedStamp ||
  !isPlacedStampSelected
) {
  placedStamp = clickedStamp;
  isPlacedStampSelected = true;

  renderPlacedStamp();

  stampCanvas.style.cursor =
    'grab';

  return;
}

isDraggingStamp = true;

dragOffsetX =
  point.x - placedStamp.x;

dragOffsetY =
  point.y - placedStamp.y;

stampCanvas.setPointerCapture(
  event.pointerId
);

stampCanvas.style.cursor =
  'grabbing';

return;
}

//Deselect when clicking empty page space
if (
  placedStamp &&
  isPlacedStampSelected
) {
  isPlacedStampSelected = false;

  isDraggingStamp = false;
  isResizingStamp = false;

  renderPlacedStamp();

  stampCanvas.style.cursor =
    'crosshair';

  return;
}

//obtain the currently selected stamp
let selectedStamp:
StampImage | null;

const dynamicTextGeneratorId =
selectedDynamicTextGeneratorId;

if (dynamicTextGeneratorId) {
  if (
    dynamicTextGeneratorId ===
      'freeText' &&
    !selectedFreeTextValue
  ) {
    openFreeTextDialog();
    return;
  }

  selectedStamp =
    await createDynamicTextGeneratorStampImage(
      dynamicTextGeneratorId,
      dynamicTextPreferredWidthRatios[
        dynamicTextGeneratorId
      ],
      dynamicTextGeneratorId ===
        'freeText'
        ? selectedFreeTextValue
        : undefined
    );

  generatedStampImages.set(
    selectedStamp.id,
    selectedStamp
  );

  generatedStampGeneratorIds.set(
    selectedStamp.id,
    dynamicTextGeneratorId
  );
} else {
  selectedStamp =
    getSelectedStampImage();
}

    if (!selectedStamp) {
      return;
    }

    const defaultWidthRatio =
  selectedStamp.preferredWidthRatio ??
  0.15;

const defaultWidth =
  stampCanvas.width *
  defaultWidthRatio;

    const aspectRatio =
      selectedStamp.image.naturalHeight /
      selectedStamp.image.naturalWidth;

    const defaultHeight =
      defaultWidth * aspectRatio;

    placedStamp = {
      id: crypto.randomUUID(),
      stampImageId: selectedStamp.id,
      pageNumber: currentPageNumber,

      x: point.x - defaultWidth / 2,
      y: point.y - defaultHeight / 2,

      width: defaultWidth,
      height: defaultHeight,
    };
    placedStamps.push(placedStamp);

    isPlacedStampSelected = true;

    renderPlacedStamp();
  }
);

//pointer move event listener
stampCanvas.addEventListener(
  'pointermove',
  event => {
    const point =
      getStampCanvasPoint(event);

      if (
        isResizingStamp &&
        placedStamp
      ) {
        const horizontalChange =
          point.x - resizeStartX;
      
        const proposedWidth =
          resizeStartWidth +
          horizontalChange;
      
        const aspectRatio =
          resizeStartHeight /
          resizeStartWidth;
      
        const maximumWidth =
          stampCanvas.width -
          placedStamp.x;

        const minimumStampWidth =
        Math.max(
          stampCanvas.width *
            minimumStampWidthRatio,
          resizeHandleSize
        );
      
        placedStamp.width = Math.min(
          Math.max(
            proposedWidth,
            minimumStampWidth
          ),
          maximumWidth
        );
      
        placedStamp.height =
          placedStamp.width *
          aspectRatio;
      
        const maximumHeight =
          stampCanvas.height -
          placedStamp.y;
      
        if (
          placedStamp.height >
          maximumHeight
        ) {
          placedStamp.height =
            maximumHeight;
      
          placedStamp.width =
            placedStamp.height /
            aspectRatio;
        }
      
        renderPlacedStamp();
        return;
      }

    if (
      !isDraggingStamp ||
      !placedStamp
    ) {
      if (
        isPointInsideResizeHandle(
          point.x,
          point.y
        )
      ) {
        stampCanvas.style.cursor =
          'nwse-resize';
      } else if (
        findPlacedStampAtPoint(
          point.x,
          point.y
        )
      ) {
        stampCanvas.style.cursor =
  isPlacedStampSelected
    ? 'grab'
    : 'pointer';
      } else {
        stampCanvas.style.cursor =
          'crosshair';
      }

      return;
    }

    const proposedX =
  point.x - dragOffsetX;

const proposedY =
  point.y - dragOffsetY;

const maximumX =
  stampCanvas.width -
  placedStamp.width;

const maximumY =
  stampCanvas.height -
  placedStamp.height;

placedStamp.x = Math.min(
  Math.max(proposedX, 0),
  maximumX
);

placedStamp.y = Math.min(
  Math.max(proposedY, 0),
  maximumY
);

    renderPlacedStamp();
  }
);

//pointer up event listener
stampCanvas.addEventListener(
  'pointerup',
  event => {
    if (
      !isDraggingStamp &&
      !isResizingStamp
    ) {
      return;
    }

    const finishedResizing =
    isResizingStamp;

    isDraggingStamp = false;
    isResizingStamp = false;

    if (
      stampCanvas.hasPointerCapture(
        event.pointerId
      )
    ) {
      stampCanvas.releasePointerCapture(
        event.pointerId
      );
    }

    if (
      finishedResizing &&
      placedStamp &&
      stampCanvas.width > 0
    ) {
      const preferredWidthRatio =
        Math.min(
          Math.max(
            placedStamp.width /
              stampCanvas.width,
            minimumStampWidthRatio
          ),
          1
        );
    
        const dynamicTextGeneratorId =
        generatedStampGeneratorIds.get(
          placedStamp.stampImageId
        );
      
      if (dynamicTextGeneratorId) {
        dynamicTextPreferredWidthRatios[
          dynamicTextGeneratorId
        ] = preferredWidthRatio;
      
        saveDynamicTextPreferredWidthRatios(
          dynamicTextPreferredWidthRatios
        );
      } else {
        setStampPreferredWidthRatio(
          placedStamp.stampImageId,
          preferredWidthRatio
        );
      
        saveCurrentStampState();
    }
  }
    const point =
      getStampCanvasPoint(event);

    if (
      isPointInsideResizeHandle(
        point.x,
        point.y
      )
    ) {
      stampCanvas.style.cursor =
        'nwse-resize';
    } else if (
      findPlacedStampAtPoint(
        point.x,
        point.y
      )
    ) {
      stampCanvas.style.cursor =
        isPlacedStampSelected
        ? 'grab'
        : 'pointer';
    } else {
      stampCanvas.style.cursor =
        'crosshair';
    }
  }
);
//Using hasPointerCapture() avoids an error if capture was already lost or released.

//Delete selected stamp
window.addEventListener(
  'keydown',
  event => {
    if (
      encryptDialog.open || selectionDialog.open ||
      event.key !== 'Delete' ||
      !placedStamp ||
      !isPlacedStampSelected
    ) {
      return;
    }

    const stampIndex =
      placedStamps.indexOf(
        placedStamp
      );

    if (stampIndex === -1) {
      return;
    }

    placedStamps.splice(
      stampIndex,
      1
    );
    
    generatedStampImages.delete(
      placedStamp.stampImageId
    );

    generatedStampGeneratorIds.delete(
      placedStamp.stampImageId
    );
    
    placedStamp = null;
    isPlacedStampSelected = false;
    isDraggingStamp = false;
    isResizingStamp = false;

    stampCanvas.style.cursor =
      'crosshair';

    renderPlacedStamp();
  }
);

//coordinate helper for dragging stamp image
function getStampCanvasPoint(
  event: PointerEvent
): {
  x: number;
  y: number;
} {
  const bounds =
    stampCanvas.getBoundingClientRect();

  const canvasScaleX =
    stampCanvas.width / bounds.width;

  const canvasScaleY =
    stampCanvas.height / bounds.height;

  return {
    x:
      (event.clientX - bounds.left) *
      canvasScaleX,

    y:
      (event.clientY - bounds.top) *
      canvasScaleY,
  };
}

//This checks whether a point lies inside the stamp’s rectangular boundary.
function findPlacedStampAtPoint(
  x: number,
  y: number
): PlacedStamp | null {
  for (
    let index =
      placedStamps.length - 1;
    index >= 0;
    index -= 1
  ) {
    const stamp =
      placedStamps[index];

    if (
      stamp.pageNumber ===
        currentPageNumber &&
      x >= stamp.x &&
      x <= stamp.x + stamp.width &&
      y >= stamp.y &&
      y <= stamp.y + stamp.height
    ) {
      return stamp;
    }
  }

  return null;
}

//this is a resize-handle hit test
function isPointInsideResizeHandle(
  x: number,
  y: number
): boolean {
  if (
    !placedStamp ||
    placedStamp.pageNumber !== currentPageNumber
  ) {
    return false;
  }

  const handleCenterX =
    placedStamp.x + placedStamp.width;

  const handleCenterY =
    placedStamp.y + placedStamp.height;

  const halfHandle =
    resizeHandleSize / 2;

  return (
    x >= handleCenterX - halfHandle &&
    x <= handleCenterX + halfHandle &&
    y >= handleCenterY - halfHandle &&
    y <= handleCenterY + halfHandle
  );
}
//This check must eventually happen before the general stamp hit test because the handle partly overlaps the stamp itself.

//handler for button to add a new stamp
addStampButton.addEventListener(
  'click',
  async () => {
    try {
      const importedFile =
        await window.pdfscribbler.openStampImage();

      if (!importedFile) {
        return;
      }

      const stampImage =
    await loadStampImage(
    importedFile.filePath,
    importedFile.name
  ); 

      addStampImage(stampImage);
      saveCurrentStampState();
      renderStampThumbnails();
      } catch (error) {
      console.error(
        'Could not add the stamp image:',
        error
      );
    }
  }
);

//handler for remove stamp button
removeStampButton.addEventListener(
  'click',
  async () => {
    const selectedStamp =
      getSelectedStampImage();

    if (!selectedStamp) {
      return;
    }

    const confirmed =
      window.confirm(
        `Remove "${selectedStamp.name}" from the stamp library?`
      );

    if (!confirmed) {
      return;
    }

    const stampIsPlaced =
      placedStamps.some(
        stamp =>
          stamp.stampImageId ===
          selectedStamp.id
      );

    const removedStamp =
      removeStampImage(
        selectedStamp.id
      );

    if (!removedStamp) {
      return;
    }

    if (stampIsPlaced) {
      detachedStampImages.set(
        removedStamp.id,
        removedStamp
      );
    }

    saveCurrentStampState();
    renderStampThumbnails();
    renderPlacedStamp();

    try {
      await window.pdfscribbler
        .deleteStampImage(
          removedStamp.filePath
        );
    } catch (error) {
      console.error(
        'Could not delete the managed stamp file:',
        error
      );
    }
  }
);

//render thumbnails of the stamps
function renderStampThumbnails(): void {
  stampThumbnailRow.replaceChildren();
  dynamicTextButtonRow.replaceChildren();

  const stampImages =
    getStampImages();

  const selectedStamp =
    getSelectedStampImage();

  const isDynamicTextGeneratorSelected =
    selectedDynamicTextGeneratorId !==
      null;

  removeStampButton.disabled =
    isDynamicTextGeneratorSelected ||
    selectedStamp === null;

  for (
    const generatorOption of
    dynamicTextGeneratorOptions
  ) {
    const thumbnail =
      document.createElement('button');

    thumbnail.type =
      'button';

    thumbnail.classList.add(
      'stamp-thumbnail',
      'dynamic-text-thumbnail'
    );

    thumbnail.title =
      generatorOption.title;

    thumbnail.textContent =
      generatorOption.label;

    if (
      selectedDynamicTextGeneratorId ===
        generatorOption.id
    ) {
      thumbnail.classList.add(
        'selected'
      );
    }

    thumbnail.addEventListener(
      'click',
      () => {
        if (
          generatorOption.id ===
            'freeText'
        ) {
          openFreeTextDialog();
          return;
        }

        selectedDynamicTextGeneratorId =
          generatorOption.id;

        renderStampThumbnails();
      }
    );

    dynamicTextButtonRow.appendChild(
      thumbnail
    );
  }

  for (
    const stampImage of stampImages
  ) {
    const thumbnail =
      document.createElement('button');

    thumbnail.type =
      'button';

    thumbnail.classList.add(
      'stamp-thumbnail'
    );

    thumbnail.title =
      stampImage.name;

    if (
      !isDynamicTextGeneratorSelected &&
      stampImage.id ===
        selectedStamp?.id
    ) {
      thumbnail.classList.add(
        'selected'
      );
    }

    const image =
      document.createElement('img');

    image.src =
      stampImage.image.src;

    image.alt =
      stampImage.name;

    thumbnail.appendChild(
      image
    );

    thumbnail.addEventListener(
      'click',
      () => {
        selectedDynamicTextGeneratorId =
          null;

        selectStampImage(
          stampImage.id
        );

        saveCurrentStampState();
        renderStampThumbnails();
      }
    );

    stampThumbnailRow.appendChild(
      thumbnail
    );
  }
}

//Add a helper that converts loaded stamps to saved data
function saveCurrentStampState(): void {
  const savedStamps = getStampImages().map(
    stamp => ({
      id: stamp.id,
      name: stamp.name,
      filePath: stamp.filePath,
      preferredWidthRatio:
        stamp.preferredWidthRatio,
    })
  );

  saveStampLibrary(savedStamps);
  saveSelectedStampId(
    getSelectedStampImageId()
  );
}

//resize large view if window is resized
let resizeTimer: ReturnType<typeof setTimeout> | undefined;
window.addEventListener('resize', () => {
  window.clearTimeout(resizeTimer);

  resizeTimer = window.setTimeout(() => {
    void renderPdf();
  }, 150);
});

// Restore the saved library and install the packaged
// default stamps once.
async function restoreStampLibrary(): Promise<void> {
  const savedStamps =
    loadStampLibrary();

  const restoredStamps: StampImage[] = [];

  for (const savedStamp of savedStamps) {
    try {
      const loadedStamp =
        await loadStampImage(
          savedStamp.filePath
        );

        restoredStamps.push({
          ...loadedStamp,
          id: savedStamp.id,
          name: savedStamp.name,
          preferredWidthRatio:
            savedStamp.preferredWidthRatio,
        });
    } catch (error) {
      console.error(
        `Could not restore stamp: ${savedStamp.filePath}`,
        error
      );
    }
  }

  replaceStampImages(
    restoredStamps
  );

  if (
    !haveDefaultStampsBeenSeeded()
  ) {
    try {
      const defaultStampFiles =
        await window.pdfscribbler
          .installDefaultStamps();

      for (
        const defaultStampFile of
          defaultStampFiles
      ) {
        const defaultStampImage =
          await loadStampImage(
            defaultStampFile.filePath,
            defaultStampFile.name
          );

        addStampImage(
          defaultStampImage
        );
      }

      markDefaultStampsSeeded();
    } catch (error) {
      console.error(
        'Could not install default stamps:',
        error
      );
    }
  }

  restoreSelectedStampImageId(
    loadSelectedStampId()
  );

  saveCurrentStampState();
  renderStampThumbnails();
}

void restoreStampLibrary();

console.log(
  '👋 This message is being logged by "renderer.ts", included via Vite',
);
