import FeatureScreen from "@/components/FeatureScreen";

export default async function ScreenRoute({ params }: { params: Promise<{ screen: string[] }> }) {
  const { screen } = await params;
  return <FeatureScreen segments={screen} />;
}
