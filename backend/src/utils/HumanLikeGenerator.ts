/**
 * 🧑 Human-Like Content Generator
 * 
 * Reusable utilities for generating human-like responses across all UX research tools.
 * This module provides natural speech patterns, emotional expressions, and realistic human behaviors.
 * 
 * @module HumanLikeGenerator
 */

/**
 * Natural speech fillers that make text sound more human
 */
export const SPEECH_FILLERS = [
  'um',
  'uh',
  'you know',
  'like',
  'I mean',
  'honestly',
  'basically',
  'actually',
  'well',
  'so',
  'I guess',
  'kind of',
  'sort of',
  'right',
  'okay so',
];

/**
 * Thinking expressions that indicate reflection
 */
export const THINKING_EXPRESSIONS = [
  "Let me think about that...",
  "That's a good question...",
  "Hmm, I'd say...",
  "If I'm being honest...",
  "Looking back...",
  "Now that you mention it...",
  "I never really thought about it, but...",
  "It's hard to put into words, but...",
  "I'd have to say...",
  "Off the top of my head...",
];

/**
 * Emotional reactions with emojis and descriptions
 */
export const EMOTIONAL_REACTIONS = {
  positive: {
    expressions: [
      { text: '(smiles)', emoji: '😊', intensity: 'mild' },
      { text: '(laughs)', emoji: '😄', intensity: 'moderate' },
      { text: '(gets excited)', emoji: '🤩', intensity: 'high' },
      { text: '(nods enthusiastically)', emoji: '👍', intensity: 'moderate' },
      { text: '(eyes light up)', emoji: '✨', intensity: 'high' },
    ],
    phrases: [
      "I really love that!",
      "That's exactly what I was looking for!",
      "This makes my life so much easier.",
      "I can't imagine going back to the old way.",
      "I've actually recommended this to friends.",
    ]
  },
  negative: {
    expressions: [
      { text: '(sighs)', emoji: '😔', intensity: 'mild' },
      { text: '(frowns)', emoji: '😞', intensity: 'moderate' },
      { text: '(looks frustrated)', emoji: '😤', intensity: 'high' },
      { text: '(shakes head)', emoji: '🙄', intensity: 'moderate' },
      { text: '(pauses, seems annoyed)', emoji: '😒', intensity: 'high' },
    ],
    phrases: [
      "That's actually really frustrating.",
      "I've given up on that feature honestly.",
      "It drives me crazy when that happens.",
      "I don't understand why it's so complicated.",
      "I've complained about this before.",
    ]
  },
  neutral: {
    expressions: [
      { text: '(shrugs)', emoji: '🤷', intensity: 'mild' },
      { text: '(considers)', emoji: '🤔', intensity: 'moderate' },
      { text: '(pauses to think)', emoji: '💭', intensity: 'moderate' },
      { text: '(tilts head)', emoji: '🧐', intensity: 'mild' },
    ],
    phrases: [
      "It's okay, I guess.",
      "I can take it or leave it.",
      "It gets the job done.",
      "Nothing special, but nothing terrible either.",
      "I'm pretty neutral on that.",
    ]
  },
  confused: {
    expressions: [
      { text: '(looks confused)', emoji: '😕', intensity: 'moderate' },
      { text: '(scratches head)', emoji: '🤨', intensity: 'mild' },
      { text: '(squints at screen)', emoji: '👀', intensity: 'moderate' },
    ],
    phrases: [
      "Wait, what does that mean?",
      "I'm not sure I understand...",
      "Is that supposed to happen?",
      "Hmm, that's not what I expected.",
      "I'm a bit lost here.",
    ]
  }
};

/**
 * Personality types for diverse participant generation
 */
export const PERSONALITY_TYPES = {
  enthusiast: {
    name: 'Enthusiast',
    traits: ['optimistic', 'talkative', 'eager', 'expressive'],
    speechStyle: 'Uses exclamations, speaks quickly, shares many details',
    responseLength: 'long',
    emotionalRange: 'highly expressive',
  },
  skeptic: {
    name: 'Skeptic',
    traits: ['critical', 'analytical', 'questioning', 'detail-oriented'],
    speechStyle: 'Questions claims, provides counterexamples, cautious praise',
    responseLength: 'moderate',
    emotionalRange: 'reserved',
  },
  pragmatist: {
    name: 'Pragmatist',
    traits: ['practical', 'efficient', 'focused', 'results-oriented'],
    speechStyle: 'Direct answers, focuses on functionality, time-conscious',
    responseLength: 'concise',
    emotionalRange: 'moderate',
  },
  storyteller: {
    name: 'Storyteller',
    traits: ['narrative', 'contextual', 'empathetic', 'relatable'],
    speechStyle: 'Uses anecdotes, provides context, relates to personal experience',
    responseLength: 'very long',
    emotionalRange: 'expressive',
  },
  minimalist: {
    name: 'Minimalist',
    traits: ['brief', 'to-the-point', 'reserved', 'quiet'],
    speechStyle: 'Short answers, needs prompting for details, introverted',
    responseLength: 'very short',
    emotionalRange: 'subtle',
  }
};

/**
 * Random name generation for diverse participants
 */
export const FIRST_NAMES = {
  male: ['James', 'Michael', 'David', 'Carlos', 'Wei', 'Ahmed', 'Marcus', 'Raj', 'Noah', 'Lucas', 'Hiroshi', 'Omar'],
  female: ['Sarah', 'Emma', 'Maria', 'Priya', 'Mei', 'Fatima', 'Aisha', 'Isabella', 'Olivia', 'Yuki', 'Zara', 'Ana'],
  neutral: ['Alex', 'Jordan', 'Taylor', 'Morgan', 'Casey', 'Riley', 'Avery', 'Quinn', 'Skyler', 'Dakota'],
};

export const LAST_NAMES = [
  'Johnson', 'Williams', 'Brown', 'Garcia', 'Chen', 'Patel', 'Kim', 'Nguyen', 'Martinez', 'Anderson',
  'Thompson', 'Rodriguez', 'Lee', 'Wilson', 'Taylor', 'Thomas', 'Moore', 'Jackson', 'White', 'Harris',
  'Nakamura', 'Ibrahim', 'Santos', 'Johansson', 'Müller', 'O\'Brien', 'Kowalski', 'Fernandez'
];

/**
 * Age groups with appropriate characteristics
 */
export const AGE_GROUPS = {
  genZ: { range: [18, 25], label: 'Gen Z', techLevel: 'native', traits: ['mobile-first', 'social-media-savvy', 'values-authenticity'] },
  youngMillennial: { range: [26, 34], label: 'Young Millennial', techLevel: 'high', traits: ['multi-platform', 'experience-focused', 'work-life-balance'] },
  olderMillennial: { range: [35, 42], label: 'Older Millennial', techLevel: 'high', traits: ['career-established', 'family-oriented', 'efficiency-focused'] },
  genX: { range: [43, 55], label: 'Gen X', techLevel: 'moderate', traits: ['pragmatic', 'value-quality', 'loyalty-oriented'] },
  boomer: { range: [56, 70], label: 'Baby Boomer', techLevel: 'variable', traits: ['relationship-focused', 'detail-oriented', 'patience'] },
};

/**
 * Occupation categories with realistic job titles
 */
export const OCCUPATIONS = {
  tech: ['Software Developer', 'Product Manager', 'UX Designer', 'Data Scientist', 'DevOps Engineer', 'Frontend Developer', 'Tech Lead'],
  business: ['Marketing Manager', 'Sales Director', 'Business Analyst', 'Account Executive', 'Operations Manager', 'Project Manager'],
  creative: ['Content Creator', 'Graphic Designer', 'Copywriter', 'Video Producer', 'Brand Strategist', 'Art Director'],
  healthcare: ['Nurse', 'Physical Therapist', 'Medical Administrator', 'Healthcare Consultant', 'Pharmacist'],
  education: ['Teacher', 'Professor', 'Educational Consultant', 'Training Specialist', 'School Administrator'],
  finance: ['Financial Analyst', 'Accountant', 'Investment Advisor', 'Bank Manager', 'Insurance Agent'],
  other: ['Freelancer', 'Entrepreneur', 'Consultant', 'Customer Service Rep', 'Retail Manager', 'Real Estate Agent'],
};

/**
 * Helper functions
 */
export class HumanLikeGenerator {
  /**
   * Get a random item from an array
   */
  static randomFrom<T>(array: T[]): T {
    return array[Math.floor(Math.random() * array.length)];
  }

  /**
   * Get multiple random items from an array without duplicates
   */
  static randomMultiple<T>(array: T[], count: number): T[] {
    const shuffled = [...array].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, Math.min(count, array.length));
  }

  /**
   * Generate a random age within a range
   */
  static randomAge(min: number = 22, max: number = 65): number {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  /**
   * Get a random speech filler
   */
  static getRandomFiller(): string {
    return this.randomFrom(SPEECH_FILLERS);
  }

  /**
   * Get a random thinking expression
   */
  static getThinkingExpression(): string {
    return this.randomFrom(THINKING_EXPRESSIONS);
  }

  /**
   * Get an emotional reaction based on sentiment
   */
  static getEmotionalReaction(sentiment: 'positive' | 'negative' | 'neutral' | 'confused'): {
    expression: { text: string; emoji: string; intensity: string };
    phrase: string;
  } {
    const reactions = EMOTIONAL_REACTIONS[sentiment];
    return {
      expression: this.randomFrom(reactions.expressions),
      phrase: this.randomFrom(reactions.phrases),
    };
  }

  /**
   * Generate a realistic participant name
   */
  static generateName(gender?: 'male' | 'female' | 'neutral'): string {
    const genderChoice = gender || this.randomFrom(['male', 'female', 'neutral'] as const);
    const firstName = this.randomFrom(FIRST_NAMES[genderChoice]);
    const lastName = this.randomFrom(LAST_NAMES);
    return `${firstName} ${lastName}`;
  }

  /**
   * Generate a complete participant profile
   */
  static generateParticipant(options?: {
    ageGroup?: keyof typeof AGE_GROUPS;
    occupationCategory?: keyof typeof OCCUPATIONS;
    personalityType?: keyof typeof PERSONALITY_TYPES;
  }): {
    name: string;
    age: number;
    occupation: string;
    personality: typeof PERSONALITY_TYPES[keyof typeof PERSONALITY_TYPES];
    ageGroup: typeof AGE_GROUPS[keyof typeof AGE_GROUPS];
  } {
    const ageGroupKey = options?.ageGroup || this.randomFrom(Object.keys(AGE_GROUPS) as (keyof typeof AGE_GROUPS)[]);
    const ageGroup = AGE_GROUPS[ageGroupKey];
    const age = this.randomAge(ageGroup.range[0], ageGroup.range[1]);
    
    const occupationCategory = options?.occupationCategory || this.randomFrom(Object.keys(OCCUPATIONS) as (keyof typeof OCCUPATIONS)[]);
    const occupation = this.randomFrom(OCCUPATIONS[occupationCategory]);
    
    const personalityKey = options?.personalityType || this.randomFrom(Object.keys(PERSONALITY_TYPES) as (keyof typeof PERSONALITY_TYPES)[]);
    const personality = PERSONALITY_TYPES[personalityKey];
    
    return {
      name: this.generateName(),
      age,
      occupation,
      personality,
      ageGroup,
    };
  }

  /**
   * Add natural speech patterns to text
   */
  static humanizeText(text: string, options?: {
    addFillers?: boolean;
    addPauses?: boolean;
    addEmotions?: boolean;
  }): string {
    let result = text;
    const opts = { addFillers: true, addPauses: true, addEmotions: false, ...options };

    // Add occasional fillers at sentence starts
    if (opts.addFillers && Math.random() > 0.6) {
      const filler = this.getRandomFiller();
      result = `${filler.charAt(0).toUpperCase() + filler.slice(1)}, ${result.charAt(0).toLowerCase() + result.slice(1)}`;
    }

    // Add pauses for longer texts
    if (opts.addPauses && result.length > 100 && Math.random() > 0.5) {
      const sentences = result.split('. ');
      if (sentences.length > 2) {
        const pauseIndex = Math.floor(sentences.length / 2);
        sentences.splice(pauseIndex, 0, '(pauses to think)');
        result = sentences.join('. ');
      }
    }

    return result;
  }

  /**
   * Generate follow-up questions based on a response
   */
  static generateFollowUpPrompts(): string[] {
    return [
      "Can you tell me more about that?",
      "What happened next?",
      "How did that make you feel?",
      "Can you give me a specific example?",
      "Why do you think that is?",
      "What would you have preferred instead?",
      "Has this happened before?",
      "Would you recommend this to others?",
    ];
  }

  /**
   * Generate interviewer reactions
   */
  static getInterviewerReaction(): string {
    return this.randomFrom([
      "That's really interesting.",
      "I see, thank you for sharing that.",
      "That's a great point.",
      "I appreciate you being so honest.",
      "That's helpful to know.",
      "Mm-hmm, go on...",
      "I understand.",
      "That makes sense.",
    ]);
  }
}

export default HumanLikeGenerator;
