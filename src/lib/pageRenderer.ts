import type {
  ArtFrame,
  ArtSize,
  Bounds,
  CanvasTextAlign,
  DrawPageOptions,
  LayoutTemplate,
  PageGeometry,
  PaperSizeId,
  PaperSizes,
  PositionOffset,
  ResizeHandle,
  TextRegion,
} from '../@types/generator'

const pageFontFamily = "'Noto Sans JP', sans-serif"
const accentColor = '#22b8cf'
const bleedGuideColor = '#dd4730'

export const defaultBleedWidthMm = 3

export const paperSizes: PaperSizes = {
  A5: { width: 148, height: 210, label: '148 × 210 mm' },
  B5: { width: 182, height: 257, label: '182 × 257 mm' },
  A4: { width: 210, height: 297, label: '210 × 297 mm' },
}

export function getPageSize(
  paperSize: PaperSizeId,
  includeBleed: boolean,
  bleedWidthMm = defaultBleedWidthMm,
) {
  const paper = paperSizes[paperSize]
  const bleed = includeBleed ? bleedWidthMm : 0
  return { width: paper.width + bleed * 2, height: paper.height + bleed * 2 }
}

export function getPageGeometry(
  width: number,
  height: number,
  paperSize: PaperSizeId,
  includeBleed: boolean,
  bleedWidthMm = defaultBleedWidthMm,
): PageGeometry {
  const size = getPageSize(paperSize, includeBleed, bleedWidthMm)
  const bleed = includeBleed ? bleedWidthMm : 0
  const bleedX = (width * bleed) / size.width
  const bleedY = (height * bleed) / size.height
  return {
    trimWidth: width - bleedX * 2,
    trimHeight: height - bleedY * 2,
    bleedX,
    bleedY,
  }
}

export const templates: LayoutTemplate[] = [
  {
    id: 'calendar',
    name: '中央に画像配置',
    backgroundColor: '#fffefa',
    art: { x: 10.5, y: 20, w: 79, h: 57 },
    date: true,
    number: 'bottom',
  },
  {
    id: 'bleed',
    name: '画面全体',
    backgroundColor: '#ffffff',
    art: { x: 0, y: 0, w: 100, h: 100 },
    date: false,
    number: 'over',
  },
  {
    id: 'postcard',
    name: 'ポストカード',
    backgroundColor: '#fffefa',
    art: { x: 10, y: 16, w: 80, h: 56 },
    date: true,
    number: 'bottom',
  },
]

export function getArtFrame(
  template: LayoutTemplate,
  width: number,
  height: number,
  offset: Partial<PositionOffset> = {},
  size?: ArtSize,
): ArtFrame {
  const u = width / 100
  return {
    x: template.art.x * u + ((offset.x ?? 0) * width) / 100,
    y: template.art.y * u + ((offset.y ?? 0) * height) / 100,
    w: size ? (size.w * width) / 100 : template.art.w * u,
    h: size
      ? (size.h * height) / 100
      : template.id === 'bleed'
        ? height
        : template.art.h * u,
  }
}

export function getArtResizeHandle(
  frame: ArtFrame,
  pageWidth: number,
): ResizeHandle {
  const size = Math.max(12, pageWidth * 0.025)
  return {
    x: frame.x + frame.w - size / 2,
    y: frame.y + frame.h - size / 2,
    size,
  }
}

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  initial: number,
): number {
  let size = initial
  ctx.font = `700 ${size}px ${pageFontFamily}`
  while (ctx.measureText(text).width > maxWidth && size > 5) {
    size -= 0.5
    ctx.font = `700 ${size}px ${pageFontFamily}`
  }
  return size
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement | null | undefined,
  frame: ArtFrame,
  zoom: number,
  offsetX: number,
  offsetY: number,
): void {
  if (!image) {
    const gradient = ctx.createLinearGradient(
      frame.x,
      frame.y,
      frame.x + frame.w,
      frame.y + frame.h,
    )
    gradient.addColorStop(0, '#e7e3d9')
    gradient.addColorStop(1, '#d6d1c4')
    ctx.fillStyle = gradient
    ctx.fillRect(frame.x, frame.y, frame.w, frame.h)
    return
  }
  const imageRatio = image.naturalWidth / image.naturalHeight
  const frameRatio = frame.w / frame.h
  let width: number, height: number
  if (imageRatio > frameRatio) {
    height = frame.h * zoom
    width = height * imageRatio
  } else {
    width = frame.w * zoom
    height = width / imageRatio
  }
  const xRange = Math.max(0, width - frame.w) / 2
  const yRange = Math.max(0, height - frame.h) / 2
  const x = frame.x + (frame.w - width) / 2 - xRange * (offsetX / 100)
  const y = frame.y + (frame.h - height) / 2 - yRange * (offsetY / 100)
  ctx.save()
  ctx.beginPath()
  ctx.rect(frame.x, frame.y, frame.w, frame.h)
  ctx.clip()
  ctx.drawImage(image, x, y, width, height)
  ctx.restore()
}

function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  font: string,
  align: CanvasTextAlign,
  color: string,
  offset: PositionOffset | undefined,
  page: { width: number; height: number },
): { bounds: Bounds; hit: Bounds } {
  ctx.font = font
  ctx.textAlign = align
  ctx.fillStyle = color
  const shiftedX = x + ((offset?.x ?? 0) * page.width) / 100
  const shiftedY = y + ((offset?.y ?? 0) * page.height) / 100
  ctx.fillText(text, shiftedX, shiftedY)

  const metrics = ctx.measureText(text)
  const fontSize = Number.parseFloat(font.match(/[\d.]+px/)?.[0] ?? '') || 12
  const ascent = metrics.actualBoundingBoxAscent || fontSize * 0.8
  const descent = metrics.actualBoundingBoxDescent || fontSize * 0.2
  const left =
    align === 'center'
      ? shiftedX - metrics.width / 2
      : align === 'right'
        ? shiftedX - metrics.width
        : shiftedX
  const bounds = {
    x: left,
    y: shiftedY - ascent,
    width: metrics.width,
    height: ascent + descent,
  }
  const padding = Math.max(5, fontSize * 0.65)
  return {
    bounds,
    hit: {
      x: left - padding,
      y: bounds.y - padding,
      width: Math.max(metrics.width, 8) + padding * 2,
      height: bounds.height + padding * 2,
    },
  }
}

function drawBleedGuide(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  bleedX: number,
  bleedY: number,
): void {
  ctx.save()
  ctx.beginPath()
  ctx.rect(-bleedX, -bleedY, width + bleedX * 2, bleedY)
  ctx.rect(-bleedX, height, width + bleedX * 2, bleedY)
  ctx.rect(-bleedX, 0, bleedX, height)
  ctx.rect(width, 0, bleedX, height)
  ctx.clip()
  ctx.fillStyle = 'rgba(221, 71, 48, .12)'
  ctx.fillRect(-bleedX, -bleedY, width + bleedX * 2, height + bleedY * 2)
  ctx.strokeStyle = bleedGuideColor
  ctx.lineWidth = Math.max(1, width * 0.0015)
  const spacing = width * 0.025
  ctx.beginPath()
  for (let x = -height - bleedY; x < width + bleedX; x += spacing) {
    ctx.moveTo(x, -bleedY)
    ctx.lineTo(x + height + bleedY * 2, height + bleedY)
  }
  ctx.stroke()
  ctx.restore()

  ctx.save()
  ctx.lineWidth = Math.max(2, width * 0.003)
  ctx.strokeStyle = '#ffffff'
  ctx.strokeRect(0, 0, width, height)
  ctx.strokeStyle = bleedGuideColor
  ctx.lineWidth = Math.max(1, width * 0.0015)
  ctx.setLineDash([width * 0.012, width * 0.008])
  ctx.strokeRect(0, 0, width, height)
  ctx.restore()
}

export function drawPage(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  options: DrawPageOptions,
): TextRegion[] {
  const {
    template,
    paperSize,
    includeBleed,
    bleedWidthMm = defaultBleedWidthMm,
    backgroundColor = template.backgroundColor,
    showBackgroundGradient,
    image,
    pageNumber,
    printedDate,
    zoom,
    offsetX,
    offsetY,
    showGuide,
    textOffsets = {},
    activeTextId,
    artOffset,
    artSize,
    activeArtFrame,
  } = options
  const {
    trimWidth: width,
    trimHeight: height,
    bleedX,
    bleedY,
  } = getPageGeometry(
    canvasWidth,
    canvasHeight,
    paperSize,
    includeBleed,
    bleedWidthMm,
  )
  const u = width / 100
  const red = Number.parseInt(backgroundColor.slice(1, 3), 16)
  const green = Number.parseInt(backgroundColor.slice(3, 5), 16)
  const blue = Number.parseInt(backgroundColor.slice(5, 7), 16)
  const backgroundBrightness = red * 0.299 + green * 0.587 + blue * 0.114
  const lightInk = backgroundBrightness < 150
  const frame = getArtFrame(template, width, height, artOffset, artSize)
  ctx.clearRect(0, 0, canvasWidth, canvasHeight)
  ctx.save()
  ctx.translate(bleedX, bleedY)
  ctx.fillStyle = backgroundColor
  ctx.fillRect(-bleedX, -bleedY, canvasWidth, canvasHeight)
  if (image || template.id !== 'bleed') {
    // Artwork touching a trim edge continues to the outside of the bleed.
    const left = frame.x <= 0.01 ? Math.min(frame.x, -bleedX) : frame.x
    const top = frame.y <= 0.01 ? Math.min(frame.y, -bleedY) : frame.y
    const right =
      frame.x + frame.w >= width - 0.01
        ? Math.max(frame.x + frame.w, width + bleedX)
        : frame.x + frame.w
    const bottom =
      frame.y + frame.h >= height - 0.01
        ? Math.max(frame.y + frame.h, height + bleedY)
        : frame.y + frame.h
    drawImageCover(
      ctx,
      image,
      { x: left, y: top, w: right - left, h: bottom - top },
      zoom,
      offsetX,
      offsetY,
    )
  }
  const textRegions: TextRegion[] = []
  const page = { width, height }

  if (template.id !== 'bleed' && !showGuide) {
    ctx.strokeStyle = lightInk ? '#fffefa' : '#1e1e1b'
    ctx.lineWidth = Math.max(1, u * 0.13)
    ctx.strokeRect(frame.x, frame.y, frame.w, frame.h)
  }
  if (image && showBackgroundGradient) {
    const shade = ctx.createLinearGradient(0, 0, 0, height)
    shade.addColorStop(0.6, 'transparent')
    shade.addColorStop(1, 'rgba(0,0,0,.55)')
    ctx.fillStyle = shade
    ctx.fillRect(-bleedX, -bleedY, canvasWidth, canvasHeight)
  }

  if (template.date) {
    const x = width * 0.75
    const y = height * 0.815
    const dateOffset = textOffsets.dateBlock
    const lineX = x + ((dateOffset?.x ?? 0) * width) / 100
    const lineY = y + ((dateOffset?.y ?? 0) * height) / 100
    ctx.strokeStyle = lightInk ? '#fffefa' : '#33332f'
    ctx.lineWidth = Math.max(1, u * 0.15)
    ctx.beginPath()
    ctx.moveTo(lineX, lineY - u * 5.5)
    ctx.lineTo(lineX, lineY + u * 4.5)
    ctx.stroke()
    const numberSize = fitText(
      ctx,
      String(pageNumber).padStart(2, '0'),
      width * 0.18,
      u * 3.1,
    )
    const dateNumberRegion = drawText(
      ctx,
      String(pageNumber).padStart(2, '0'),
      x + u * 1.8,
      y - u * 1.8,
      `700 ${numberSize}px ${pageFontFamily}`,
      'left',
      lightInk ? '#fffefa' : '#292926',
      dateOffset,
      page,
    )
    const dateRegion = drawText(
      ctx,
      printedDate || 'YYYY-MM-DD',
      x + u * 1.8,
      y + u * 2,
      `400 ${u * 1.65}px ${pageFontFamily}`,
      'left',
      lightInk ? '#fffefa' : '#292926',
      dateOffset,
      page,
    )
    const dateRegions = [dateNumberRegion, dateRegion]
    const linePadding = Math.max(5, u * 2)
    const hitRects = [
      ...dateRegions.map((region) => region.hit),
      {
        x: lineX - linePadding,
        y: lineY - u * 5.5 - linePadding,
        width: linePadding * 2,
        height: u * 10 + linePadding * 2,
      },
    ]
    const bounds = [
      ...dateRegions.map((region) => region.bounds),
      {
        x: lineX - ctx.lineWidth / 2,
        y: lineY - u * 5.5,
        width: ctx.lineWidth,
        height: u * 10,
      },
    ]
    const enclosingRect = (rects: Bounds[]): Bounds => {
      const left = Math.min(...rects.map((rect) => rect.x))
      const top = Math.min(...rects.map((rect) => rect.y))
      const right = Math.max(...rects.map((rect) => rect.x + rect.width))
      const bottom = Math.max(...rects.map((rect) => rect.y + rect.height))
      return { x: left, y: top, width: right - left, height: bottom - top }
    }
    textRegions.push({
      id: 'dateBlock',
      bounds: enclosingRect(bounds),
      hit: enclosingRect(hitRects),
    })
  }

  if (template.number === 'bottom') {
    textRegions.push({
      id: 'footerNumber',
      ...drawText(
        ctx,
        String(pageNumber),
        width / 2,
        height - u * 4.2,
        `700 ${u * 2.1}px ${pageFontFamily}`,
        'center',
        lightInk ? '#fffefa' : '#20201e',
        textOffsets.footerNumber,
        page,
      ),
    })
  }
  if (template.number === 'over') {
    textRegions.push({
      id: 'overNumber',
      ...drawText(
        ctx,
        String(pageNumber).padStart(2, '0'),
        width - u * 5,
        height - u * 4.5,
        `700 ${u * 2.1}px ${pageFontFamily}`,
        'right',
        image || lightInk ? '#fffefa' : '#20201e',
        textOffsets.overNumber,
        page,
      ),
    })
  }
  if (showGuide && activeTextId) {
    const region = textRegions.find((item) => item.id === activeTextId)
    if (region) {
      ctx.save()
      ctx.strokeStyle = accentColor
      ctx.lineWidth = Math.max(1, u * 0.2)
      ctx.setLineDash([u * 0.6, u * 0.45])
      ctx.strokeRect(
        region.hit.x,
        region.hit.y,
        region.hit.width,
        region.hit.height,
      )
      ctx.restore()
    }
  }
  if (showGuide) {
    ctx.save()
    ctx.strokeStyle = activeArtFrame ? accentColor : 'rgba(34, 184, 207, .85)'
    ctx.lineWidth = Math.max(1, u * 0.15)
    ctx.strokeRect(frame.x, frame.y, frame.w, frame.h)
    const handle = getArtResizeHandle(frame, width)
    ctx.fillStyle = '#fffefa'
    ctx.fillRect(
      handle.x - handle.size / 2,
      handle.y - handle.size / 2,
      handle.size,
      handle.size,
    )
    ctx.strokeStyle = accentColor
    ctx.lineWidth = Math.max(2, u * 0.3)
    ctx.strokeRect(
      handle.x - handle.size / 2,
      handle.y - handle.size / 2,
      handle.size,
      handle.size,
    )
    ctx.restore()
  }
  if (showGuide && includeBleed) {
    drawBleedGuide(ctx, width, height, bleedX, bleedY)
  }
  ctx.restore()
  return textRegions
}
