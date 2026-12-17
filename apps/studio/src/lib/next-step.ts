// The one next step for a car, in plain words. Shared by Today's car cards and the job page's big button.
export const NEXT_STEP_LABEL: Record<string, string> = {
  PENDING_VEHICLE: "Car is here",
  VEHICLE_RECEIVED: "Start work",
  IN_PROGRESS: "Work done, check it",
  QUALITY_CHECK: "Car is ready",
  READY_FOR_DELIVERY: "Hand over car",
};

/** Where the car stands now, in the words staff use on the floor. */
export const STAGE_LABEL: Record<string, string> = {
  PENDING_VEHICLE: "Not here yet",
  STANDBY: "Waiting for a bay",
  VEHICLE_RECEIVED: "Car is here",
  IN_PROGRESS: "Working on it",
  QUALITY_CHECK: "Final check",
  READY_FOR_DELIVERY: "Ready to give back",
};

/** Garage bays are grey, studio bays (wash, protection) are AutoDeck orange. */
export const isGarageType = (bayType: string | undefined): boolean => bayType === "general";
