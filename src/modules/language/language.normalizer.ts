export interface NormalizedLanguageText {
  text: string;
  tokens: string[];
}

const contractions: Readonly<Record<string, string>> = {
  "i'm": 'i am',
  "you're": 'you are',
  "he's": 'he is',
  "she's": 'she is',
  "it's": 'it is',
  "we're": 'we are',
  "they're": 'they are',

  "i've": 'i have',
  "you've": 'you have',
  "we've": 'we have',
  "they've": 'they have',

  "i'll": 'i will',
  "you'll": 'you will',
  "we'll": 'we will',
  "they'll": 'they will',

  "don't": 'do not',
  "doesn't": 'does not',
  "didn't": 'did not',
  "can't": 'can not',
  cannot: 'can not',
  "couldn't": 'could not',
  "won't": 'will not',
  "wouldn't": 'would not',
  "shouldn't": 'should not',

  "isn't": 'is not',
  "aren't": 'are not',
  "wasn't": 'was not',
  "weren't": 'were not',

  "haven't": 'have not',
  "hasn't": 'has not',
  "hadn't": 'had not',

  "that's": 'that is',
  "what's": 'what is',
  "let's": 'let us',
};

export class LanguageNormalizer {
  normalize(input: string): NormalizedLanguageText {
    let text = input.normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"');

    // Remove URLs and email addresses.
    text = text
      .replace(/https?:\/\/[^\s]+/gi, ' ')
      .replace(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi, ' ');

    // Remove quoted examples from language evidence.
    // Keep the original input unchanged for inference.
    text = text
      .replace(/"[^"]*"/g, ' ')
      .replace(/`[^`]*`/g, ' ')
      .replace(/(^|\s)'([^']+)'(?=\s|[?.!,;:]|$)/g, '$1 ');

    const originalTokens = text.match(/\p{L}+(?:'\p{L}+)*/gu) ?? [];

    const tokens = originalTokens.flatMap((token) => {
      const expanded = contractions[token];

      return expanded ? expanded.split(' ') : [token];
    });

    return {
      text: tokens.join(' '),
      tokens,
    };
  }
}

export const languageNormalizer = new LanguageNormalizer();
