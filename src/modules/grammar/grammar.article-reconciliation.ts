import { GRAMMAR_CONFIG } from './grammar.config.js';

import { reconstructCorrection, resolveEditPositions } from './grammar.edit-position.js';

import type { CompactResponse } from '../conversation/conversation.compact.schema.js';

import type { ConversationMode } from '../conversation/conversation.types.js';

import type { ContextualGrammarResult } from './grammar.context.js';

export function reconcileMissingArticleMetadata(
  data: CompactResponse,
  mode: ConversationMode,
  context: ContextualGrammarResult,
  hasIdiomHints = false,
): CompactResponse | null {
  const d = context.detection;

  // ==========================================
  // 1. ELIGIBILITY & SAFETY
  // ==========================================

  if (
    data.lang !== 'en' ||
    data.correct !== false ||
    !data.fix ||
    !d.suggestedSentence ||
    d.status !== 'incorrect' ||
    d.isCorrect !== false ||
    !d.errors.length ||
    d.errors.some(
      (e) => !Number.isFinite(e.confidence) || e.confidence < GRAMMAR_CONFIG.MIN_RULE_CONFIDENCE,
    ) ||
    d.protections.length ||
    context.hints.length ||
    context.suppressed.length ||
    hasIdiomHints ||
    data.idioms.length ||
    /[\r\n"'“”‘’`]/.test(d.original + data.fix)
  ) {
    return null;
  }

  // ==========================================
  // 2. VERIFY EXISTING MODEL EDITS
  // ==========================================

  const local = resolveEditPositions(d.original, data.edits, d.suggestedSentence);

  if (
    !local.positions ||
    reconstructCorrection(d.original, local.positions) !== d.suggestedSentence
  ) {
    return null;
  }

  // ==========================================
  // 3. SUPPORTED ARTICLE CONSTRUCTIONS
  // ==========================================

  const pattern =
    // eslint-disable-next-line max-len
    /(?:^| and )(?:i|you|he|she|we|they) did not (understood) (question|message|instruction|report|explanation)(?= and |[.!?]?$)/dgi;

  const repaired: CompactResponse[] = [];

  // ==========================================
  // 4. FIND MISSING ARTICLE METADATA
  // ==========================================

  for (const match of d.original.matchAll(pattern)) {
    const verb = match.indices?.[1];

    const noun = match.indices?.[2];

    if (
      !verb ||
      !noun ||
      !d.errors.some(
        (e) =>
          e.ruleId === 'GR001' &&
          e.original === 'understood' &&
          e.replacement === 'understand' &&
          e.startIndex === verb[0] &&
          e.endIndex === verb[1],
      )
    ) {
      continue;
    }

    const from = d.original.slice(noun[0], noun[1]);

    for (const article of ['the', /^[aeiou]/i.test(from) ? 'an' : 'a']) {
      const edit = {
        from,
        to: `${article} ${from}`,
      };

      const combined = [
        ...local.positions,
        {
          start: noun[0],
          end: noun[1],
          edit,
        },
      ].sort((a, b) => a.start - b.start);

      // ======================================
      // 5. OVERLAP SAFETY
      // ======================================

      if (combined.some((p, i) => i > 0 && p.start < combined[i - 1].end)) {
        continue;
      }

      // ======================================
      // 6. EXACT MODEL FIX VERIFICATION
      // ======================================

      if (reconstructCorrection(d.original, combined) !== data.fix) {
        continue;
      }

      const edits = combined.map((p) => p.edit);

      const final = resolveEditPositions(d.original, edits, data.fix);

      if (!final.positions || reconstructCorrection(d.original, final.positions) !== data.fix) {
        continue;
      }

      // ======================================
      // 7. ADD MISSING EXPLANATION
      // ======================================

      const reason =
        mode === 'bilingual'
          ? `Tambahkan "${article}" sebelum kata benda tunggal "${from}".`
          : `Add "${article}" before the singular countable noun "${from}".`;

      repaired.push({
        ...data,

        edits,

        why: [data.why.trim(), reason].filter(Boolean).join(' '),
      });
    }
  }

  // ==========================================
  // 8. UNIQUE REPAIR ONLY
  // ==========================================

  return repaired.length === 1 ? repaired[0] : null;
}
