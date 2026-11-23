import { StationLibrary } from '@/components/StationLibrary';
import { getSceneInner, isVisibleToLearners, loadContent } from '@/content/load';
import { DISCIPLINES, type Discipline, type Scene } from '@/content/schema';

type HomeProps = {
  searchParams: Promise<{ discipline?: string | string[] }>;
};

export default async function HomePage({ searchParams }: HomeProps) {
  const content = await loadContent();
  const stations = content.stations.filter(isVisibleToLearners);

  const params = await searchParams;
  const requested = Array.isArray(params.discipline) ? params.discipline[0] : params.discipline;
  const initialDiscipline: Discipline | 'all' = DISCIPLINES.includes(requested as Discipline)
    ? (requested as Discipline)
    : 'all';

  const previews: Record<string, { scene: Scene; inner: string }> = {};
  const sceneIds = [...new Set(stations.flatMap((station) => station.visual.scene ? [station.visual.scene] : []))];
  await Promise.all(
    sceneIds.map(async (sceneId) => {
      const scene = content.scenesById.get(sceneId);
      if (!scene) return;
      previews[sceneId] = { scene, inner: await getSceneInner(scene) };
    }),
  );

  return <StationLibrary stations={stations} assets={content.assets} previews={previews} initialDiscipline={initialDiscipline} />;
}
