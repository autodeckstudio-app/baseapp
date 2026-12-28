// The cars we have our own pictures of come first: a picture is quicker to find than a name.
export interface CarChoice { make: string; model: string; year?: number; note?: string }
export const SEEN_CARS: CarChoice[] = [
  { make: "Hyundai", model: "Creta" }, { make: "Maruti Suzuki", model: "Swift", year: 2024, note: "2024 on" }, { make: "Maruti Suzuki", model: "Swift", year: 2022, note: "before 2024" },
  { make: "Tata", model: "Punch" }, { make: "Maruti Suzuki", model: "Fronx" }, { make: "Kia", model: "Seltos" }, { make: "Honda", model: "City" },
  { make: "Mahindra", model: "Scorpio" }, { make: "Mahindra", model: "Thar Roxx" }, { make: "Toyota", model: "Innova Hycross" },
];
