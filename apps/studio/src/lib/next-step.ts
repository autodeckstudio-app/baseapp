// The one next step for a car, in plain words. Shared by Today's car cards and the job page's big button.
export const NEXT_STEP_LABEL: Record<string, string> = {
  PENDING_VEHICLE: "Car is here",
  VEHICLE_RECEIVED: "Start work",
  IN_PROGRESS: "Work done",
  QUALITY_CHECK: "Car is ready",
  READY_FOR_DELIVERY: "Give car back",
};

/** Garage bays are grey, studio bays (wash, protection) are AutoDeck orange. */
export const isGarageType = (bayType: string | undefined): boolean => bayType === "general";
