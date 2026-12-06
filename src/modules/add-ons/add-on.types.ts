export const ADD_ON_INPUT_TYPES = ["CHECKBOX", "QUANTITY"] as const;

export type AddOnInputType = (typeof ADD_ON_INPUT_TYPES)[number];

// A checkbox add-on is one or nothing, whatever a car's offer still says.
export const maxQuantityFor = (inputType: string, offered: number) =>
  inputType === "CHECKBOX" ? 1 : offered;
