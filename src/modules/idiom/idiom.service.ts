import { performance } from 'node:perf_hooks';

import { idiomDataset } from './idiom.dataset.js';
import { idiomDetector } from './idiom.detector.js';

import type { IdiomCategory, IdiomDetectionResult, IdiomEntry } from './idiom.types.js';

interface ListOptions {
  category?: IdiomCategory;
  search?: string;
}

export class IdiomService {
  detect(text: string): IdiomDetectionResult {
    const startedAt = performance.now();

    const idioms = idiomDetector.detect(text);

    const processingTimeMs = performance.now() - startedAt;

    return {
      original: text,

      hasIdiomCandidates: idioms.length > 0,

      totalDetected: idioms.length,

      idioms,

      metrics: {
        processingTimeMs: Math.round(processingTimeMs * 10000) / 10000,

        dictionarySize: idiomDataset.length,
      },
    };
  }

  list(options: ListOptions = {}): IdiomEntry[] {
    let results = idiomDataset;

    if (options.category) {
      results = results.filter((item) => item.category === options.category);
    }

    if (options.search) {
      const search = options.search.toLowerCase();

      results = results.filter(
        (item) =>
          item.phrase.toLowerCase().includes(search) ||
          item.meaning.en.toLowerCase().includes(search) ||
          item.meaning.id.toLowerCase().includes(search),
      );
    }

    return results;
  }

  findById(id: string): IdiomEntry | null {
    return idiomDataset.find((item) => item.id === id) ?? null;
  }
}

export const idiomService = new IdiomService();
