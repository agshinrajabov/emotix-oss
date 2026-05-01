import { useMutation } from '@tanstack/react-query';
import { generatePitchDeck, GeneratePitchDeckResponse } from '../api/pitchDeck';

export function useGeneratePitchDeck() {
  return useMutation<GeneratePitchDeckResponse, Error, string>({
    mutationFn: (projectId: string) => generatePitchDeck(projectId),
  });
}
