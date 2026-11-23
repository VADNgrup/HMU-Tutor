import type { InteractionSpec, InteractionType } from '@/content/schema';
import type { InteractionModule } from './types';
import { audioCount } from './interactions/audio-count';
import { hotspotSequence } from './interactions/hotspot-sequence';
import { imageRegion } from './interactions/image-region';
import { sequence } from './interactions/sequence';

/**
 * Thêm một kiểu tương tác mới = thêm 1 file trong interactions/ và 1 dòng ở đây.
 * Không cần sửa StationPlayer hay schema của trạm.
 */
export const interactions: Record<InteractionType, InteractionModule<any, any>> = {
  'hotspot-sequence': hotspotSequence,
  sequence,
  'audio-count': audioCount,
  'image-region': imageRegion,
};

export function getInteractionModule(type: InteractionType): InteractionModule<any, InteractionSpec> {
  return interactions[type];
}
