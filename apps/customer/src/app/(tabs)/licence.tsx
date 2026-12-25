// Your driving licence, on its own page: see it, add it or replace it.
import { useAuth } from "../../hooks/useAuth";
import { uploadLicensePhoto } from "../../lib/vehicle-service";
import { LicenceSection } from "../../ui/LicenceSection";
import { ObjectHeader } from "../../ui/ObjectHeader";
import { Loading, Screen } from "../../ui/kit";

export default function LicenceScreen() {
  const auth = useAuth();
  if (auth.status !== "ready") return <Loading />;
  return (
    <Screen appBar="Driving licence" header={<ObjectHeader object="club" title="Driving licence" sub="Private. Only you and the studio can see it." />}>
      <LicenceSection customerId={auth.customerDocId} scope={JSON.stringify([auth.user.uid, auth.customerDocId, auth.claims.tenantId])} upload={uploadLicensePhoto} />
    </Screen>
  );
}
