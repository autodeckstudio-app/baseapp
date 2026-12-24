// Repairs are one of the areas in Services. This address stays so older links still open the right place.
import { Redirect } from "expo-router";
import { areaPath } from "../../lib/services-area";
import { pathParams } from "../../lib/services-navigation";

export default function RepairsScreen() {
  return <Redirect href={{ pathname: "/(tabs)/catalogue", params: pathParams(areaPath("repair")) }} />;
}
