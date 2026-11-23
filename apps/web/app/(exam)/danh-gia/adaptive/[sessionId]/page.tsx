import { AdaptiveExamContent } from "@/features/assessment/components/AdaptiveExamContent";

export default async function Page({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  return <AdaptiveExamContent sessionId={sessionId} />;
}
