/** A rack photo handed from one page to the rack survey it opens (New asset → the rack builder): the survey reads it
 * as the rack's front as soon as it opens, with what the person said about it. Kept in memory only: a reload loses
 * it, and the survey then asks for the photo as usual. */
export interface HandedPhoto {
  file: File;
  hint: string;
}

const handed = new Map<string, HandedPhoto>();

export function handRackPhoto(survey: string, photo: HandedPhoto): void {
  handed.set(survey, photo);
}

/** The photo handed to this survey, once: taking it removes it. */
export function takeRackPhoto(survey: string): HandedPhoto | undefined {
  const p = handed.get(survey);
  handed.delete(survey);
  return p;
}

/** Whether a description speaks of a rack (English or Italian), so the rack builder is offered for its photo. */
export function speaksOfRack(text: string): boolean {
  return /\b(rack|racks|armadio|armadi|cabinet)\b/i.test(text);
}
