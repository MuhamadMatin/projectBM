import type { AlgorithmMode } from '~/types/benchmark'

export type VisualizerViewMode = 'bars' | 'array'

export type TraceStepStatus =
  | 'init'
  | 'shift'
  | 'compare'
  | 'match_char'
  | 'mismatch'
  | 'found'
  | 'done'

export interface FoundRange {
  start: number
  end: number
}

export interface TraceStep {
  stepNumber: number
  shiftIndex: number
  patternIndex: number
  activeTextIndex: number
  status: TraceStepStatus
  message: string
  comparisons: number
  shifts: number
  matches: number
  foundRanges: FoundRange[]
  iterativeCodeLine: number
  recursiveCodeLine: number
  callStackLabel: string | null
  stackDepth: number
}

export interface TraceCodeLine {
  lineNumber: number
  code: string
}

export const MAX_VISUALIZER_TEXT_LENGTH = 48
export const MAX_VISUALIZER_PATTERN_LENGTH = 16

export const ITERATIVE_CODE_LINES: readonly TraceCodeLine[] = [
  { lineNumber: 1, code: 'function naiveIterative(T, P):' },
  { lineNumber: 2, code: '  n = len(T), m = len(P), matches = 0' },
  { lineNumber: 3, code: '  for s = 0 to n - m:' },
  { lineNumber: 4, code: '    j = 0' },
  { lineNumber: 5, code: '    while j < m:' },
  { lineNumber: 6, code: '      if T[s + j] != P[j]: break' },
  { lineNumber: 7, code: '      j = j + 1' },
  { lineNumber: 8, code: '    if j == m: matches = matches + 1' },
  { lineNumber: 9, code: '  return matches' }
]

export const RECURSIVE_CODE_LINES: readonly TraceCodeLine[] = [
  { lineNumber: 1, code: 'function scanShiftsRec(T, P, s):' },
  { lineNumber: 2, code: '  if s > len(T) - len(P): return 0' },
  { lineNumber: 3, code: '  found = matchCharRec(T, P, s, 0)' },
  { lineNumber: 4, code: '  return found + scanShiftsRec(T, P, s + 1)' },
  { lineNumber: 5, code: 'function matchCharRec(T, P, s, j):' },
  { lineNumber: 6, code: '  if j == len(P): return 1' },
  { lineNumber: 7, code: '  if T[s + j] != P[j]: return 0' },
  { lineNumber: 8, code: '  return matchCharRec(T, P, s, j + 1)' }
]

function displayChar(ch: string): string {
  return ch === ' ' ? '␣' : ch
}

function cloneRanges(ranges: FoundRange[]): FoundRange[] {
  return ranges.map((r) => ({ start: r.start, end: r.end }))
}

/**
 * Membangkitkan jejak langkah (execution trace) Naive String Matching versi Iteratif.
 * Pencocokan dilakukan manual karakter demi karakter (tanpa .includes/.indexOf/RegEx).
 */
function buildIterativeTrace(
  rawText: string,
  rawPattern: string,
  caseInsensitive: boolean
): TraceStep[] {
  const n = rawText.length
  const m = rawPattern.length
  const maxShift = n - m
  const normText = caseInsensitive ? rawText.toLowerCase() : rawText
  const normPattern = caseInsensitive ? rawPattern.toLowerCase() : rawPattern

  const steps: TraceStep[] = []
  const foundRanges: FoundRange[] = []

  let comparisons = 0
  let shifts = 0
  let matches = 0

  const pushStep = (payload: Omit<TraceStep, 'stepNumber' | 'foundRanges'>) => {
    steps.push({
      ...payload,
      stepNumber: steps.length,
      foundRanges: cloneRanges(foundRanges)
    })
  }

  pushStep({
    shiftIndex: 0,
    patternIndex: -1,
    activeTextIndex: -1,
    status: 'init',
    message:
      maxShift < 0
        ? `Panjang pola (${m}) melebihi panjang teks (${n}); tidak ada pergeseran valid.`
        : `Siap menelusuri ${n} karakter teks dengan pola "${rawPattern}" (m = ${m}).`,
    comparisons: 0,
    shifts: 0,
    matches: 0,
    iterativeCodeLine: 2,
    recursiveCodeLine: 1,
    callStackLabel: null,
    stackDepth: 0
  })

  if (m === 0 || maxShift < 0) {
    pushStep({
      shiftIndex: 0,
      patternIndex: -1,
      activeTextIndex: -1,
      status: 'done',
      message: 'Selesai · Total 0 perbandingan, 0 kecocokan ditemukan.',
      comparisons: 0,
      shifts: 0,
      matches: 0,
      iterativeCodeLine: 9,
      recursiveCodeLine: 2,
      callStackLabel: null,
      stackDepth: 0
    })
    return steps
  }

  for (let s = 0; s <= maxShift; s++) {
    shifts++

    pushStep({
      shiftIndex: s,
      patternIndex: 0,
      activeTextIndex: s,
      status: 'shift',
      message: `Pergeseran s = ${s}: menempatkan jendela pola pada T[${s}..${s + m - 1}].`,
      comparisons,
      shifts,
      matches,
      iterativeCodeLine: 3,
      recursiveCodeLine: 3,
      callStackLabel: null,
      stackDepth: 0
    })

    let j = 0
    while (j < m) {
      const textIdx = s + j
      const textCh = rawText[textIdx] ?? ''
      const patCh = rawPattern[j] ?? ''

      comparisons++

      pushStep({
        shiftIndex: s,
        patternIndex: j,
        activeTextIndex: textIdx,
        status: 'compare',
        message: `Membandingkan T[${textIdx}] ('${displayChar(textCh)}') dengan P[${j}] ('${displayChar(patCh)}')`,
        comparisons,
        shifts,
        matches,
        iterativeCodeLine: 6,
        recursiveCodeLine: 7,
        callStackLabel: null,
        stackDepth: 0
      })

      if (normText[textIdx] !== normPattern[j]) {
        pushStep({
          shiftIndex: s,
          patternIndex: j,
          activeTextIndex: textIdx,
          status: 'mismatch',
          message: `Tidak cocok di T[${textIdx}] ('${displayChar(textCh)}') ≠ P[${j}] ('${displayChar(patCh)}') → hentikan loop & geser s.`,
          comparisons,
          shifts,
          matches,
          iterativeCodeLine: 6,
          recursiveCodeLine: 7,
          callStackLabel: null,
          stackDepth: 0
        })
        break
      }

      pushStep({
        shiftIndex: s,
        patternIndex: j,
        activeTextIndex: textIdx,
        status: 'match_char',
        message: `Cocok! T[${textIdx}] ('${displayChar(textCh)}') == P[${j}] ('${displayChar(patCh)}') → lanjut j = ${j + 1}.`,
        comparisons,
        shifts,
        matches,
        iterativeCodeLine: 7,
        recursiveCodeLine: 8,
        callStackLabel: null,
        stackDepth: 0
      })
      j++
    }

    if (j === m) {
      matches++
      foundRanges.push({ start: s, end: s + m - 1 })
      pushStep({
        shiftIndex: s,
        patternIndex: m - 1,
        activeTextIndex: s + m - 1,
        status: 'found',
        message: `Cocok penuh di indeks ${s}..${s + m - 1}! Total kecocokan: ${matches}.`,
        comparisons,
        shifts,
        matches,
        iterativeCodeLine: 8,
        recursiveCodeLine: 6,
        callStackLabel: null,
        stackDepth: 0
      })
    }
  }

  pushStep({
    shiftIndex: maxShift,
    patternIndex: -1,
    activeTextIndex: -1,
    status: 'done',
    message: `Selesai (Iteratif) · ${comparisons} perbandingan karakter, ${shifts} pergeseran, ${matches} kecocokan ditemukan.`,
    comparisons,
    shifts,
    matches,
    iterativeCodeLine: 9,
    recursiveCodeLine: 2,
    callStackLabel: null,
    stackDepth: 0
  })

  return steps
}

/**
 * Membangkitkan jejak langkah Naive String Matching versi Rekursif (dan mode Keduanya)
 * dengan pelacakan Call Stack Frame serta pemetaan baris kode sinkron untuk Iteratif & Rekursif.
 */
function buildRecursiveOrBothTrace(
  rawText: string,
  rawPattern: string,
  caseInsensitive: boolean,
  isBothMode: boolean
): TraceStep[] {
  const n = rawText.length
  const m = rawPattern.length
  const maxShift = n - m
  const normText = caseInsensitive ? rawText.toLowerCase() : rawText
  const normPattern = caseInsensitive ? rawPattern.toLowerCase() : rawPattern

  const steps: TraceStep[] = []
  const foundRanges: FoundRange[] = []

  let comparisons = 0
  let shifts = 0
  let matches = 0

  const pushStep = (payload: Omit<TraceStep, 'stepNumber' | 'foundRanges'>) => {
    steps.push({
      ...payload,
      stepNumber: steps.length,
      foundRanges: cloneRanges(foundRanges)
    })
  }

  pushStep({
    shiftIndex: 0,
    patternIndex: -1,
    activeTextIndex: -1,
    status: 'init',
    message:
      maxShift < 0
        ? `Panjang pola (${m}) melebihi panjang teks (${n}); kasus dasar langsung mengembalikan 0.`
        : isBothMode
          ? `Memulai perbandingan sinkron Iteratif & Rekursif pada ${n} karakter dengan pola "${rawPattern}".`
          : `Memulai rekursi scanShiftsRec(T, "${rawPattern}", s=0) pada ${n} karakter.`,
    comparisons: 0,
    shifts: 0,
    matches: 0,
    iterativeCodeLine: 2,
    recursiveCodeLine: 1,
    callStackLabel: 'scanShiftsRec(s=0) · depth: 1',
    stackDepth: 1
  })

  if (m === 0 || maxShift < 0) {
    pushStep({
      shiftIndex: 0,
      patternIndex: -1,
      activeTextIndex: -1,
      status: 'done',
      message: 'Selesai · Kasus dasar s > n - m mengembalikan 0.',
      comparisons: 0,
      shifts: 0,
      matches: 0,
      iterativeCodeLine: 9,
      recursiveCodeLine: 2,
      callStackLabel: 'return 0 · depth: 1',
      stackDepth: 1
    })
    return steps
  }

  // Rekursi pencocokan karakter j = 0 .. m - 1
  function matchCharRec(s: number, j: number, shiftDepth: number): boolean {
    const currentDepth = shiftDepth + j + 1

    if (j === m) {
      matches++
      foundRanges.push({ start: s, end: s + m - 1 })
      pushStep({
        shiftIndex: s,
        patternIndex: m - 1,
        activeTextIndex: s + m - 1,
        status: 'found',
        message: `Cocok penuh di indeks ${s}..${s + m - 1}! Total kecocokan: ${matches}.`,
        comparisons,
        shifts,
        matches,
        iterativeCodeLine: 8,
        recursiveCodeLine: 6,
        callStackLabel: `matchCharRec(s=${s}, j=${j}) → return 1 · depth: ${currentDepth}`,
        stackDepth: currentDepth
      })
      return true
    }

    const textIdx = s + j
    const textCh = rawText[textIdx] ?? ''
    const patCh = rawPattern[j] ?? ''

    comparisons++

    pushStep({
      shiftIndex: s,
      patternIndex: j,
      activeTextIndex: textIdx,
      status: 'compare',
      message: `Membandingkan T[${textIdx}] ('${displayChar(textCh)}') dengan P[${j}] ('${displayChar(patCh)}')`,
      comparisons,
      shifts,
      matches,
      iterativeCodeLine: 6,
      recursiveCodeLine: 7,
      callStackLabel: `matchCharRec(s=${s}, j=${j}) · depth: ${currentDepth}`,
      stackDepth: currentDepth
    })

    if (normText[textIdx] !== normPattern[j]) {
      pushStep({
        shiftIndex: s,
        patternIndex: j,
        activeTextIndex: textIdx,
        status: 'mismatch',
        message: `Mismatch di T[${textIdx}] ('${displayChar(textCh)}') ≠ P[${j}] ('${displayChar(patCh)}') → geser s + 1.`,
        comparisons,
        shifts,
        matches,
        iterativeCodeLine: 6,
        recursiveCodeLine: 7,
        callStackLabel: `matchCharRec(s=${s}, j=${j}) → return 0 · depth: ${currentDepth}`,
        stackDepth: currentDepth
      })
      return false
    }

    pushStep({
      shiftIndex: s,
      patternIndex: j,
      activeTextIndex: textIdx,
      status: 'match_char',
      message: `Cocok! T[${textIdx}] ('${displayChar(textCh)}') == P[${j}] ('${displayChar(patCh)}') → lanjut j = ${j + 1}.`,
      comparisons,
      shifts,
      matches,
      iterativeCodeLine: 7,
      recursiveCodeLine: 8,
      callStackLabel: `matchCharRec(s=${s}, j=${j}) → recurse j+1 · depth: ${currentDepth}`,
      stackDepth: currentDepth
    })

    return matchCharRec(s, j + 1, shiftDepth)
  }

  // Rekursi pergeseran posisi s = 0 .. n - m
  function scanShiftsRec(s: number, depth: number): void {
    if (s > maxShift) {
      pushStep({
        shiftIndex: maxShift,
        patternIndex: -1,
        activeTextIndex: -1,
        status: 'done',
        message: isBothMode
          ? `Selesai (Iteratif & Rekursif) · ${comparisons} perbandingan karakter, ${shifts} pergeseran, ${matches} kecocokan.`
          : `Selesai (Rekursif) · Kasus dasar s=${s} > ${maxShift}. Total ${comparisons} perbandingan, ${matches} kecocokan.`,
        comparisons,
        shifts,
        matches,
        iterativeCodeLine: 9,
        recursiveCodeLine: 2,
        callStackLabel: `scanShiftsRec(s=${s}) → return 0 · depth: ${depth}`,
        stackDepth: depth
      })
      return
    }

    shifts++
    pushStep({
      shiftIndex: s,
      patternIndex: 0,
      activeTextIndex: s,
      status: 'shift',
      message: isBothMode
        ? `Pergeseran s = ${s}: jendela pola pada T[${s}..${s + m - 1}] (Rekursif depth ${depth}).`
        : `Memanggil scanShiftsRec(s=${s}) → memulai matchCharRec(s=${s}, j=0).`,
      comparisons,
      shifts,
      matches,
      iterativeCodeLine: 3,
      recursiveCodeLine: 3,
      callStackLabel: `scanShiftsRec(s=${s}) · depth: ${depth}`,
      stackDepth: depth
    })

    matchCharRec(s, 0, depth)

    if (!isBothMode && s < maxShift) {
      pushStep({
        shiftIndex: s,
        patternIndex: -1,
        activeTextIndex: -1,
        status: 'shift',
        message: `Melanjutkan rekursi ke shift berikutnya: scanShiftsRec(s=${s + 1}).`,
        comparisons,
        shifts,
        matches,
        iterativeCodeLine: 3,
        recursiveCodeLine: 4,
        callStackLabel: `scanShiftsRec(s=${s}) → call s=${s + 1} · depth: ${depth}`,
        stackDepth: depth
      })
    }

    scanShiftsRec(s + 1, depth + 1)
  }

  scanShiftsRec(0, 1)
  return steps
}

/**
 * Memangkas teks sampel panjang dari dataset Amazon agar tetap <= 48 karakter
 * sembari menjaga agar posisi kecocokan tetap berada di dalam potongan teks.
 */
export function buildVisualizerSnippet(
  fullText: string,
  matchStart: number,
  matchEnd: number,
  maxLength = 30
): string {
  const safeMax = Math.min(maxLength, MAX_VISUALIZER_TEXT_LENGTH)
  if (fullText.length <= safeMax) {
    return fullText
  }

  const matchLen = Math.max(matchEnd - matchStart + 1, 1)
  const padBefore = Math.max(Math.floor((safeMax - matchLen) / 2), 0)
  let start = Math.max(matchStart - padBefore, 0)
  if (start + safeMax > fullText.length) {
    start = Math.max(fullText.length - safeMax, 0)
  }

  return fullText.slice(start, start + safeMax).trim()
}

export function useAlgorithmTrace() {
  function generateTrace(
    text: string,
    pattern: string,
    mode: AlgorithmMode,
    caseInsensitive: boolean
  ): TraceStep[] {
    const cleanText = text.slice(0, MAX_VISUALIZER_TEXT_LENGTH)
    const cleanPattern = pattern.slice(0, MAX_VISUALIZER_PATTERN_LENGTH)

    if (mode === 'iterative') {
      return buildIterativeTrace(cleanText, cleanPattern, caseInsensitive)
    }

    return buildRecursiveOrBothTrace(cleanText, cleanPattern, caseInsensitive, mode === 'both')
  }

  return {
    generateTrace
  }
}
