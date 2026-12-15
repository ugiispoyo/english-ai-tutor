export class TutorDeadlineError extends Error {
  constructor() {
    super('Tutor application deadline exceeded');

    this.name = 'TutorDeadlineError';
  }
}

export class TutorCancelledError extends Error {
  constructor() {
    super('Tutor request cancelled');

    this.name = 'TutorCancelledError';
  }
}
