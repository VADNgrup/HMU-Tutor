import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { StationPlayer } from '@/components/StationPlayer';
import {
  getSceneForStation,
  getSceneInner,
  getStationAssets,
  isVisibleToLearners,
  loadContent,
} from '@/content/load';

type StationPageProps = {
  params: Promise<{ stationId: string }>;
};

/**
 * Trang trạm đọc nội dung và biến môi trường REQUIRE_PUBLISHED lúc chạy,
 * để chế độ chỉ-hiện-bản-đã-duyệt không bị lách qua HTML dựng sẵn.
 */
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: StationPageProps): Promise<Metadata> {
  const { stationId } = await params;
  const content = await loadContent();
  const station = content.stationsById.get(stationId);
  if (!station) return { title: 'Không tìm thấy trạm' };
  return {
    title: `${station.code} · ${station.title}`,
    description: station.description,
  };
}

export default async function StationPage({ params }: StationPageProps) {
  const { stationId } = await params;
  const content = await loadContent();
  const station = content.stationsById.get(stationId);

  if (!station || !isVisibleToLearners(station)) notFound();

  const scene = await getSceneForStation(station);
  const [sceneInner, assets] = await Promise.all([
    scene ? getSceneInner(scene) : Promise.resolve(null),
    getStationAssets(station),
  ]);

  return <StationPlayer station={station} scene={scene} sceneInner={sceneInner} assets={assets} />;
}
