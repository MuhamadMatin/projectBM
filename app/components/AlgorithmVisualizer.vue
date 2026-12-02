<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import {
  buildVisualizerSnippet,
  ITERATIVE_CODE_LINES,
  MAX_VISUALIZER_PATTERN_LENGTH,
  RECURSIVE_CODE_LINES,
  useAlgorithmTrace,
} from "~/composables/useAlgorithmTrace";
import type {
  TraceStep,
  VisualizerViewMode,
} from "~/composables/useAlgorithmTrace";
import type {
  BenchmarkRow,
  SampleMatchItem,
  SimulationConfig,
} from "~/types/benchmark";

const props = defineProps<{
  config: SimulationConfig;
  latestRow: BenchmarkRow | null;
  samples: SampleMatchItem[];
}>();

// Kecepatan pemutaran internal tetap (tanpa slider Speed maupun Size)
const PLAYBACK_INTERVAL_MS = 420;

// Skala tinggi batang nilai ASCII murni kelas standar bawaan Tailwind CSS
const ASCII_BAR_HEIGHT_CLASSES = [
  "h-8",
  "h-10",
  "h-12",
  "h-14",
  "h-16",
  "h-20",
  "h-24",
  "h-28",
  "h-32",
  "h-36",
] as const;

const { generateTrace } = useAlgorithmTrace();

const viewMode = ref<VisualizerViewMode>("bars");
const currentStepIndex = ref(0);
const isPlaying = ref(false);

let playTimer: ReturnType<typeof setInterval> | null = null;

// Pratinjau judul produk & kategori sesuai chip quick-pick di Panel Kontrol Simulasi
const PRODUCT_PREVIEW_MAP: Record<string, string> = {
  samsung: "Samsung Galaxy S23 Ultra",
  apple: "Apple AirPods Pro 2nd Gen",
  sony: "Sony WH-1000XM5 Headphones",
  nike: "Nike Air Force 1 Sneakers",
  logitech: "Logitech MX Master 3S Mouse",
};

const CATEGORY_PREVIEW_MAP: Record<string, string> = {
  electronics: "Electronics & Accessories",
  shoes: "Men's Running Shoes & Gear",
  toys: "Toys, Games & Puzzles",
  home: "Home & Kitchen Appliances",
  books: "Books & Audio Literature",
};

// Seluruh pengaturan (sumber, kata kunci, metode, skenario, sensitivitas huruf)
// otomatis mengikuti Panel Kontrol Simulasi
const activeText = computed<string>(() => {
  if (props.config.scenario === "worst") {
    return "AAAAAAAAAAAAAAAAAAAA";
  }

  const rawKeyword = props.config.keyword.trim();
  const normalizedKey = rawKeyword.toLowerCase();

  // Gunakan sampel nyata dari hasil simulasi hanya jika sumber, skenario, dan kata kuncinya cocok
  const firstSample = props.samples[0];
  if (
    firstSample &&
    props.latestRow &&
    props.latestRow.source === props.config.source &&
    props.latestRow.scenario === props.config.scenario &&
    props.latestRow.keyword.toLowerCase() === normalizedKey
  ) {
    return buildVisualizerSnippet(
      firstSample.text,
      firstSample.matchStart,
      firstSample.matchEnd,
      30,
    );
  }

  // Untuk Best Case, tampilkan judul/kategori nyata tanpa kata kunci agar berhenti di karakter pertama
  if (props.config.scenario === "best") {
    return props.config.source === "products"
      ? "Wireless Noise Audio Kit"
      : "Home & Kitchen Appliances";
  }

  if (props.config.source === "products") {
    const presetTitle = PRODUCT_PREVIEW_MAP[normalizedKey];
    if (presetTitle) {
      return presetTitle;
    }
    if (rawKeyword.length > 0) {
      return `Official ${rawKeyword} Pro Edition`.slice(0, 32).trim();
    }
    return "Samsung Galaxy S23 Ultra";
  }

  const presetCategory = CATEGORY_PREVIEW_MAP[normalizedKey];
  if (presetCategory) {
    return presetCategory;
  }
  if (rawKeyword.length > 0) {
    return `${rawKeyword} & Accessories`.slice(0, 32).trim();
  }
  return "Electronics & Accessories";
});

const activePattern = computed<string>(() => {
  const rawKeyword = props.config.keyword.trim();

  if (props.config.scenario === "worst") {
    const len = Math.min(Math.max(rawKeyword.length, 5), 8);
    return "A".repeat(len - 1) + "B";
  }

  if (rawKeyword.length > 0) {
    return rawKeyword.slice(0, MAX_VISUALIZER_PATTERN_LENGTH);
  }

  return props.config.source === "products" ? "Samsung" : "Electronics";
});

const steps = computed<TraceStep[]>(() =>
  generateTrace(
    activeText.value,
    activePattern.value,
    props.config.method,
    props.config.caseInsensitive,
  ),
);

const totalSteps = computed(() => Math.max(steps.value.length - 1, 0));

const currentStep = computed<TraceStep>(() => {
  const fallback: TraceStep = {
    stepNumber: 0,
    shiftIndex: 0,
    patternIndex: -1,
    activeTextIndex: -1,
    status: "init",
    message: "Siap menjalankan visualisasi.",
    comparisons: 0,
    shifts: 0,
    matches: 0,
    foundRanges: [],
    iterativeCodeLine: 1,
    recursiveCodeLine: 1,
    callStackLabel: null,
    stackDepth: 0,
  };
  return steps.value[currentStepIndex.value] ?? steps.value[0] ?? fallback;
});

const progressPercent = computed(() => {
  if (totalSteps.value <= 0) return 0;
  return Math.round((currentStepIndex.value / totalSteps.value) * 100);
});

const textChars = computed<string[]>(() => Array.from(activeText.value));
const patternChars = computed<string[]>(() => Array.from(activePattern.value));

const asciiRange = computed(() => {
  if (textChars.value.length === 0) return { min: 32, max: 122 };
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const ch of textChars.value) {
    const code = ch.charCodeAt(0);
    if (code < min) min = code;
    if (code > max) max = code;
  }
  return { min, max };
});

const scenarioLabel = computed(() => {
  if (props.config.scenario === "best") return "Best Case";
  if (props.config.scenario === "worst") return "Worst Case";
  return "Average (Real)";
});

const showIterativeCode = computed(
  () => props.config.method === "iterative" || props.config.method === "both",
);

const showRecursiveCode = computed(
  () => props.config.method === "recursive" || props.config.method === "both",
);

function stopPlayback(): void {
  if (playTimer !== null) {
    clearInterval(playTimer);
    playTimer = null;
  }
  isPlaying.value = false;
}

function togglePlayback(): void {
  if (isPlaying.value) {
    stopPlayback();
    return;
  }

  if (currentStepIndex.value >= totalSteps.value) {
    currentStepIndex.value = 0;
  }

  isPlaying.value = true;
  playTimer = setInterval(() => {
    if (currentStepIndex.value < totalSteps.value) {
      currentStepIndex.value++;
    } else {
      stopPlayback();
    }
  }, PLAYBACK_INTERVAL_MS);
}

function stepPrev(): void {
  stopPlayback();
  if (currentStepIndex.value > 0) {
    currentStepIndex.value--;
  }
}

function stepNext(): void {
  stopPlayback();
  if (currentStepIndex.value < totalSteps.value) {
    currentStepIndex.value++;
  }
}

function resetPlayback(): void {
  stopPlayback();
  currentStepIndex.value = 0;
}

function handleScrubberInput(event: Event): void {
  stopPlayback();
  const target = event.target as HTMLInputElement;
  const parsed = Number.parseInt(target.value, 10);
  if (!Number.isNaN(parsed)) {
    currentStepIndex.value = Math.max(0, Math.min(parsed, totalSteps.value));
  }
}

function setViewMode(mode: VisualizerViewMode): void {
  viewMode.value = mode;
}

function displayChar(ch: string): string {
  return ch === " " ? "␣" : ch;
}

function isInFoundRange(textIdx: number): boolean {
  for (const range of currentStep.value.foundRanges) {
    if (textIdx >= range.start && textIdx <= range.end) {
      return true;
    }
  }
  return false;
}

/**
 * Menentukan kelas warna sel/batang karakter Teks T[i] pada langkah aktif
 * mengikuti palet resmi design.md (Light & Dark Mode).
 */
function getTextCellColorClass(index: number, isBar: boolean): string {
  const step = currentStep.value;
  const patLen = patternChars.value.length;

  if (index === step.activeTextIndex) {
    if (step.status === "compare") {
      return isBar
        ? "bg-blue-600 dark:bg-blue-400 border-blue-600 dark:border-blue-400"
        : "border-2 border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-400 dark:bg-blue-950 dark:text-blue-300 font-medium";
    }
    if (step.status === "mismatch") {
      return isBar
        ? "bg-red-700 dark:bg-red-500 border-red-700 dark:border-red-500"
        : "border-2 border-red-700 bg-red-50 text-red-700 dark:border-red-500 dark:bg-red-950 dark:text-red-400 font-medium";
    }
    if (step.status === "match_char" || step.status === "found") {
      return isBar
        ? "bg-green-700 dark:bg-green-500 border-green-700 dark:border-green-500"
        : "border-2 border-green-700 bg-green-50 text-green-700 dark:border-green-500 dark:bg-green-950 dark:text-green-400 font-medium";
    }
  }

  // Karakter sebelumnya dalam jendela shift aktif yang sudah cocok
  if (
    step.patternIndex > 0 &&
    step.status !== "done" &&
    step.status !== "init" &&
    index >= step.shiftIndex &&
    index < step.shiftIndex + step.patternIndex
  ) {
    return isBar
      ? "bg-green-700 dark:bg-green-500 border-green-700 dark:border-green-500"
      : "border-2 border-green-700 bg-green-50 text-green-700 dark:border-green-500 dark:bg-green-950 dark:text-green-400 font-medium";
  }

  // Karakter yang sudah pernah terbukti cocok penuh
  if (isInFoundRange(index)) {
    return isBar
      ? "bg-green-700 dark:bg-green-500 border-green-700 dark:border-green-500"
      : "border border-green-700 bg-green-50 text-green-700 dark:border-green-500 dark:bg-green-950 dark:text-green-400 font-medium";
  }

  // Sorotan lembut jendela shift aktif (s .. s + m - 1)
  if (
    step.status !== "init" &&
    step.status !== "done" &&
    index >= step.shiftIndex &&
    index < step.shiftIndex + patLen
  ) {
    return isBar
      ? "bg-zinc-400 dark:bg-zinc-600 border-zinc-400 dark:border-zinc-600"
      : "border border-zinc-400 bg-zinc-100 text-zinc-900 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100";
  }

  return isBar
    ? "bg-zinc-300 dark:bg-zinc-700 border-zinc-300 dark:border-zinc-700"
    : "border border-zinc-200 bg-zinc-50 text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100";
}

/**
 * Menentukan kelas warna sel Pola P[j] pada langkah aktif.
 */
function getPatternCellColorClass(j: number): string {
  const step = currentStep.value;

  if (step.status === "found") {
    return "border-2 border-green-700 bg-green-50 text-green-700 dark:border-green-500 dark:bg-green-950 dark:text-green-400 font-medium";
  }

  if (j === step.patternIndex) {
    if (step.status === "compare") {
      return "border-2 border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-400 dark:bg-blue-950 dark:text-blue-300 font-medium";
    }
    if (step.status === "mismatch") {
      return "border-2 border-red-700 bg-red-50 text-red-700 dark:border-red-500 dark:bg-red-950 dark:text-red-400 font-medium";
    }
    if (step.status === "match_char") {
      return "border-2 border-green-700 bg-green-50 text-green-700 dark:border-green-500 dark:bg-green-950 dark:text-green-400 font-medium";
    }
  }

  if (step.patternIndex > 0 && j < step.patternIndex) {
    return "border-2 border-green-700 bg-green-50 text-green-700 dark:border-green-500 dark:bg-green-950 dark:text-green-400 font-medium";
  }

  return "border border-zinc-200 bg-zinc-50 text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100";
}

/**
 * Memetakan nilai ASCII karakter T[i] ke kelas tinggi standar bawaan Tailwind CSS.
 */
function getAsciiBarHeightClass(ch: string): string {
  const code = ch.charCodeAt(0);
  const { min, max } = asciiRange.value;
  if (max <= min) {
    return ASCII_BAR_HEIGHT_CLASSES[4];
  }
  const ratio = (code - min) / (max - min);
  const bucket = Math.min(
    ASCII_BAR_HEIGHT_CLASSES.length - 1,
    Math.max(0, Math.round(ratio * (ASCII_BAR_HEIGHT_CLASSES.length - 1))),
  );
  return ASCII_BAR_HEIGHT_CLASSES[bucket] ?? "h-16";
}

// Reset langkah otomatis setiap kali pengaturan di Panel Kontrol Simulasi berubah
watch(
  [
    activeText,
    activePattern,
    () => props.config.method,
    () => props.config.caseInsensitive,
  ],
  () => {
    stopPlayback();
    currentStepIndex.value = 0;
  },
);

onBeforeUnmount(() => {
  stopPlayback();
});
</script>

<template>
  <div
    id="visualisasi"
    class="p-4 md:p-6 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg space-y-6 scroll-mt-16 transition-colors"
  >
    <!-- 1. Header Status, Indikator Metode (gaya Grafik Running Time) & Toggle Array/Bars -->
    <div
      class="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800"
    >
      <div class="space-y-1">
        <span
          class="text-base md:text-lg font-medium text-zinc-900 dark:text-zinc-50"
        >
          Visualisasi Cara Kerja Algoritma berdasarkan Nilai ASCII
        </span>
        <p class="text-sm text-zinc-600 dark:text-zinc-400 mt-0.5">
          {{ currentStep.message }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-3">
        <!-- Indikator Metode Aktif dari Panel Kontrol Simulasi (Gaya identik dengan Grafik Running Time) -->
        <div class="flex items-center gap-4 font-mono text-xs">
          <span
            v-if="showIterativeCode"
            class="inline-flex items-center gap-1.5 text-zinc-900 dark:text-zinc-100"
          >
            Iteratif
          </span>
          <span
            v-if="showRecursiveCode"
            class="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400"
          >
            Rekursif
          </span>
        </div>

        <!-- Toggle Array / Bars (Disamakan persis dengan Linear / Log pada RuntimeChart) -->
        <div class="inline-flex bg-zinc-100 dark:bg-zinc-900 p-0.5 rounded">
          <button
            type="button"
            class="px-2.5 py-1 font-mono text-xs rounded transition-colors"
            :class="
              viewMode === 'array'
                ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 border border-zinc-200 dark:border-zinc-700'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            "
            @click="setViewMode('array')"
          >
            Array
          </button>
          <button
            type="button"
            class="px-2.5 py-1 font-mono text-xs rounded transition-colors"
            :class="
              viewMode === 'bars'
                ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 border border-zinc-200 dark:border-zinc-700'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            "
            @click="setViewMode('bars')"
          >
            Bars
          </button>
        </div>
      </div>
    </div>

    <!-- Strip Ringkasan Pengaturan Sinkron dari Panel Kontrol Simulasi & Counter -->
    <div
      class="flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs font-mono"
    >
      <div
        class="flex flex-wrap items-center gap-2 text-zinc-500 dark:text-zinc-400"
      >
        <span
          class="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
        >
          {{
            props.config.source === "products" ? "Data Produk" : "Data Kategori"
          }}
        </span>
        <span
          class="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
        >
          {{ scenarioLabel }}
        </span>
        <span
          class="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
        >
          Pola: "{{ activePattern }}"
        </span>
        <span
          class="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
        >
          {{
            props.config.caseInsensitive ? "Case-Insensitive" : "Case-Sensitive"
          }}
        </span>
      </div>

      <div class="tabular-nums text-zinc-600 dark:text-zinc-400">
        Comparisons:
        <span class="font-medium text-zinc-900 dark:text-zinc-100">{{
          currentStep.comparisons
        }}</span>
        · Shifts:
        <span class="font-medium text-zinc-900 dark:text-zinc-100">{{
          currentStep.shifts
        }}</span>
        · Matches:
        <span class="font-medium text-green-700 dark:text-green-400">{{
          currentStep.matches
        }}</span>
      </div>
    </div>

    <!-- Indikator Call Stack (muncul saat metode Rekursif atau Keduanya aktif) -->
    <div
      v-if="showRecursiveCode && currentStep.callStackLabel"
      class="flex flex-wrap items-center gap-2"
    >
      <div
        class="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-blue-600 dark:text-blue-400"
      >
        <span class="w-2 h-2 bg-blue-600 dark:bg-blue-400"></span>
        <p>Call Stack (Rekursif): {{ currentStep.callStackLabel }}</p>
      </div>
    </div>

    <!-- 2A. KANVAS MODE BARS: Visualisasi Nilai ASCII Karakter T[i] -->
    <div v-if="viewMode === 'bars'" class="space-y-2">
      <div class="w-full overflow-x-auto py-2">
        <div class="inline-flex flex-col gap-2 min-w-max">
          <!-- Baris Batang Vertikal Teks T berdasarkan Nilai ASCII -->
          <div class="flex items-end gap-1.5 h-44 pt-4">
            <div
              v-for="(ch, index) in textChars"
              :key="`bar-char-${index}`"
              class="w-9 md:w-10 flex flex-col items-center justify-end gap-1"
            >
              <span
                class="font-mono text-xs text-zinc-900 dark:text-zinc-100 leading-none"
              >
                {{ displayChar(ch) }}
              </span>
              <span
                class="font-mono text-xs text-zinc-400 dark:text-zinc-500 tabular-nums leading-none"
              >
                {{ ch.charCodeAt(0) }}
              </span>
              <div
                class="w-full rounded-t border transition-all duration-200"
                :class="[
                  getAsciiBarHeightClass(ch),
                  getTextCellColorClass(index, true),
                ]"
              ></div>
            </div>
          </div>

          <!-- Baris Indeks & Pointer s / j -->
          <div
            class="flex items-start gap-1.5 border-t border-zinc-200 dark:border-zinc-800 pt-1.5"
          >
            <div
              v-for="(_, index) in textChars"
              :key="`bar-idx-${index}`"
              class="w-9 md:w-10 flex flex-col items-center font-mono text-xs"
            >
              <span class="text-zinc-400 dark:text-zinc-500 tabular-nums">{{
                index
              }}</span>
              <span
                v-if="
                  index === currentStep.shiftIndex &&
                  currentStep.status !== 'init' &&
                  currentStep.status !== 'done'
                "
                class="text-zinc-900 dark:text-zinc-100 font-medium leading-tight"
              >
                ▲s
              </span>
              <span
                v-if="index === currentStep.activeTextIndex"
                class="text-blue-600 dark:text-blue-400 font-medium leading-tight"
              >
                ▲j
              </span>
            </div>
          </div>

          <!-- Baris Jendela Pola P Bergeser di Bawah Batang Karakter -->
          <div class="flex items-center gap-1.5 pt-1">
            <div
              v-for="pad in currentStep.shiftIndex"
              :key="`bar-pad-${pad}`"
              class="w-9 md:w-10 shrink-0"
            ></div>
            <div
              v-for="(pch, j) in patternChars"
              :key="`bar-pat-${j}`"
              class="w-9 h-8 md:w-10 flex flex-col items-center justify-center font-mono text-xs rounded transition-colors"
              :class="getPatternCellColorClass(j)"
            >
              <span>{{ displayChar(pch) }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 2B. KANVAS MODE ARRAY: Sliding Window Kotak Karakter + Nilai ASCII -->
    <div v-else class="w-full overflow-x-auto py-4">
      <div class="inline-flex flex-col gap-3 min-w-max">
        <!-- Baris Indeks -->
        <div class="flex items-center gap-1.5">
          <span
            class="w-14 shrink-0 font-mono text-xs text-zinc-400 dark:text-zinc-500"
            >Idx</span
          >
          <div
            v-for="(_, index) in textChars"
            :key="`arr-idx-${index}`"
            class="w-9 md:w-10 text-center font-mono text-xs text-zinc-400 dark:text-zinc-500 tabular-nums"
          >
            {{ index }}
          </div>
        </div>

        <!-- Baris Nilai ASCII -->
        <div class="flex items-center gap-1.5">
          <span
            class="w-14 shrink-0 font-mono text-xs text-zinc-400 dark:text-zinc-500"
            >ASCII</span
          >
          <div
            v-for="(ch, index) in textChars"
            :key="`arr-ascii-${index}`"
            class="w-9 md:w-10 text-center font-mono text-xs text-zinc-500 dark:text-zinc-400 tabular-nums"
          >
            {{ ch.charCodeAt(0) }}
          </div>
        </div>

        <!-- Baris Teks Target T -->
        <div class="flex items-center gap-1.5">
          <span
            class="w-14 shrink-0 font-mono text-xs font-medium text-zinc-600 dark:text-zinc-400"
          >
            Teks T
          </span>
          <div
            v-for="(ch, index) in textChars"
            :key="`arr-t-${index}`"
            class="w-9 h-9 md:w-10 md:h-10 flex items-center justify-center font-mono text-sm rounded transition-colors"
            :class="getTextCellColorClass(index, false)"
          >
            {{ displayChar(ch) }}
          </div>
        </div>

        <!-- Baris Pola P Bergeser Sesuai Shift s -->
        <div class="flex items-center gap-1.5">
          <span
            class="w-14 shrink-0 font-mono text-xs font-medium text-zinc-600 dark:text-zinc-400"
          >
            Pola P
          </span>
          <div
            v-for="pad in currentStep.shiftIndex"
            :key="`arr-pad-${pad}`"
            class="w-9 md:w-10 shrink-0"
          ></div>
          <div
            v-for="(pch, j) in patternChars"
            :key="`arr-p-${j}`"
            class="w-9 h-9 md:w-10 md:h-10 flex items-center justify-center font-mono text-sm rounded transition-colors"
            :class="getPatternCellColorClass(j)"
          >
            {{ displayChar(pch) }}
          </div>
        </div>

        <!-- Baris Pointer s dan j -->
        <div class="flex items-start gap-1.5">
          <span
            class="w-14 shrink-0 font-mono text-xs text-zinc-400 dark:text-zinc-500"
            >Ptr</span
          >
          <div
            v-for="(_, index) in textChars"
            :key="`arr-ptr-${index}`"
            class="w-9 md:w-10 flex flex-col items-center font-mono text-xs"
          >
            <span
              v-if="
                index === currentStep.shiftIndex &&
                currentStep.status !== 'init' &&
                currentStep.status !== 'done'
              "
              class="text-zinc-900 dark:text-zinc-100 font-medium"
            >
              ▲ s
            </span>
            <span
              v-if="index === currentStep.activeTextIndex"
              class="text-blue-600 dark:text-blue-400 font-medium"
            >
              ▲ j={{ currentStep.patternIndex }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- 3. Legenda Status Warna -->
    <div
      class="flex flex-wrap items-center gap-4 text-xs text-zinc-600 dark:text-zinc-400"
    >
      <span class="inline-flex items-center gap-1.5">
        <span
          class="w-2.5 h-2.5 bg-blue-600 dark:bg-blue-400 inline-block"
        ></span>
        Comparing
      </span>
      <span class="inline-flex items-center gap-1.5">
        <span
          class="w-2.5 h-2.5 bg-green-700 dark:bg-green-500 inline-block"
        ></span>
        Found
      </span>
      <span class="inline-flex items-center gap-1.5">
        <span
          class="w-2.5 h-2.5 bg-red-700 dark:bg-red-500 inline-block"
        ></span>
        Mismatch
      </span>
    </div>

    <!-- 4. Timeline Scrubber & Kontrol Pemutaran Ringkas (Tanpa Speed, Size, dan Pengaturan Duplikat) -->
    <div class="space-y-3">
      <div class="flex items-center gap-3">
        <label for="visualizer-scrubber" class="sr-only"
          >Timeline langkah visualisasi</label
        >
        <input
          id="visualizer-scrubber"
          type="range"
          min="0"
          :max="totalSteps"
          :value="currentStepIndex"
          class="w-full h-1.5 bg-zinc-200 dark:bg-zinc-800 cursor-pointer accent-blue-600 dark:accent-blue-400"
          @input="handleScrubberInput"
        />
        <span
          class="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400 w-10 text-right"
        >
          {{ progressPercent }}%
        </span>
      </div>

      <div class="flex flex-wrap items-center gap-2 pt-1 justify-between">
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-50 dark:hover:bg-zinc-200 dark:text-zinc-950 text-xs font-medium transition-colors"
            @click="togglePlayback"
          >
            <svg
              v-if="!isPlaying"
              class="w-3.5 h-3.5"
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M8 5v14l11-7z" />
            </svg>
            <svg
              v-else
              class="w-3.5 h-3.5"
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
            </svg>
            <span>{{ isPlaying ? "Pause" : "Play" }}</span>
          </button>

          <button
            type="button"
            aria-label="Langkah sebelumnya"
            :disabled="currentStepIndex <= 0"
            class="inline-flex items-center justify-center w-9 h-9 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700 disabled:opacity-40 transition-colors"
            @click="stepPrev"
          >
            <svg
              class="w-4 h-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="m15 18-6-6 6-6"
              />
            </svg>
          </button>

          <button
            type="button"
            aria-label="Langkah berikutnya"
            :disabled="currentStepIndex >= totalSteps"
            class="inline-flex items-center justify-center w-9 h-9 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700 disabled:opacity-40 transition-colors"
            @click="stepNext"
          >
            <svg
              class="w-4 h-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="m9 18 6-6-6-6"
              />
            </svg>
          </button>

          <button
            type="button"
            class="h-9 px-3 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-xs text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors"
            @click="resetPlayback"
          >
            Reset
          </button>
        </div>

        <span
          class="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400 pl-1"
        >
          Step {{ currentStepIndex }} / {{ totalSteps }}
        </span>
      </div>
    </div>

    <!-- 5. Panel Kode Sinkron (Mengikuti Pilihan Metode di Panel Kontrol Simulasi) -->
    <div
      class="grid grid-cols-1 gap-4"
      :class="props.config.method === 'both' ? 'lg:grid-cols-2' : ''"
    >
      <!-- Blok Kode Iteratif -->
      <div
        v-if="showIterativeCode"
        class="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 overflow-hidden"
      >
        <div
          class="px-4 py-2 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between"
        >
          <span
            class="text-xs font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
          >
            Iterative
          </span>
          <span
            class="text-xs font-mono text-zinc-400 dark:text-zinc-500 tabular-nums"
          >
            Line {{ currentStep.iterativeCodeLine }}
          </span>
        </div>

        <div class="py-2 font-mono text-xs md:text-sm overflow-x-auto">
          <div
            v-for="line in ITERATIVE_CODE_LINES"
            :key="`iter-${line.lineNumber}`"
            class="px-4 py-1 flex items-center gap-4 whitespace-pre transition-colors"
            :class="
              currentStep.iterativeCodeLine === line.lineNumber
                ? 'bg-blue-50 border-l-2 border-blue-600 text-zinc-900 font-medium dark:bg-blue-950 dark:border-blue-400 dark:text-zinc-50'
                : 'text-zinc-600 dark:text-zinc-400'
            "
          >
            <span
              class="w-5 text-right select-none text-zinc-400 dark:text-zinc-600 shrink-0 tabular-nums"
            >
              {{ line.lineNumber }}
            </span>
            <span>{{ line.code }}</span>
          </div>
        </div>
      </div>

      <!-- Blok Kode Rekursif -->
      <div
        v-if="showRecursiveCode"
        class="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 overflow-hidden"
      >
        <div
          class="px-4 py-2 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between"
        >
          <span
            class="text-xs font-mono uppercase tracking-wider text-blue-600 dark:text-blue-400"
          >
            Recursive
          </span>
          <span
            class="text-xs font-mono text-zinc-400 dark:text-zinc-500 tabular-nums"
          >
            Line {{ currentStep.recursiveCodeLine }}
          </span>
        </div>

        <div class="py-2 font-mono text-xs md:text-sm overflow-x-auto">
          <div
            v-for="line in RECURSIVE_CODE_LINES"
            :key="`rec-${line.lineNumber}`"
            class="px-4 py-1 flex items-center gap-4 whitespace-pre transition-colors"
            :class="
              currentStep.recursiveCodeLine === line.lineNumber
                ? 'bg-blue-50 border-l-2 border-blue-600 text-zinc-900 font-medium dark:bg-blue-950 dark:border-blue-400 dark:text-zinc-50'
                : 'text-zinc-600 dark:text-zinc-400'
            "
          >
            <span
              class="w-5 text-right select-none text-zinc-400 dark:text-zinc-600 shrink-0 tabular-nums"
            >
              {{ line.lineNumber }}
            </span>
            <span>{{ line.code }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
