export function buildPositionAwareGrammarPrompt(): string {
  return [
    'POSITION-AWARE GRAMMAR REQUIREMENTS:',

    // ======================================
    // 1. INDEPENDENT GRAMMAR EVALUATION
    // ======================================

    'Evaluate every clause independently.',

    'A valid construction in one clause does not make other clauses correct.',

    'Review all strong grammar evidence before deciding correctness.',

    'Return correct=false when at least one actual grammar error remains.',

    // ======================================
    // 2. CONTEXTUAL PROTECTION SCOPE
    // ======================================

    'Contextual grammar hints apply only to their matching source construction.',

    'Do not extend contextual protection to unrelated occurrences of the same word.',

    'A word may have different grammatical roles in the same sentence.',

    'Preserve valid noun constructions while correcting independent verb errors.',

    // ======================================
    // 3. REPEATED EDIT OCCURRENCES
    // ======================================

    'Each edit represents one occurrence in the original sentence.',

    // eslint-disable-next-line max-len
    'When the same replacement is applied to multiple occurrences, include one edit entry for each occurrence.',

    'Identical edit entries are allowed and required for identical repeated corrections.',

    'Never deduplicate repeated correction entries.',

    // ======================================
    // 4. CORRECTION RECONSTRUCTION
    // ======================================

    'Every change in fix must be represented by the edits array.',

    'All edit.from values must occur in the original sentence.',

    'Edits must refer to separate, non-overlapping source spans.',

    'Do not combine unrelated corrections into an ambiguous replacement.',

    'Applying all edits to the original sentence must reconstruct the complete fix.',

    // ======================================
    // 5. FINAL SELF-CHECK
    // ======================================

    'Before returning JSON, verify that:',

    '- All actual grammar errors are corrected.',

    '- All valid constructions remain preserved.',

    '- Repeated corrections include the required number of edit entries.',

    '- The edits array reconstructs the entire corrected sentence.',

    '- The correctness classification agrees with the final analysis.',

    'Return only the required JSON response.',
  ].join('\n');
}
