export const postCategories = {
  food: { label: "Comida", className: "bg-[#F7E7A6] text-[#9A7B1E]", selectedClassName: "peer-checked:bg-[#9A7B1E] peer-checked:text-white" },
  nap: { label: "Siesta", className: "bg-[#E7DCF6] text-[#7B5FC0]", selectedClassName: "peer-checked:bg-[#7B5FC0] peer-checked:text-white" },
  activity: { label: "Actividad", className: "bg-[#C7E7F1] text-[#2E89A6]", selectedClassName: "peer-checked:bg-[#2E89A6] peer-checked:text-white" },
  achievement: { label: "Logro", className: "bg-[#CFEBD8] text-[#3E9B6C]", selectedClassName: "peer-checked:bg-[#3E9B6C] peer-checked:text-white" },
  mood: { label: "Ánimo", className: "bg-[#F9D2DE] text-[#C56486]", selectedClassName: "peer-checked:bg-[#C56486] peer-checked:text-white" },
  photo: { label: "Foto", className: "bg-[#FBD8CC] text-[#D9684A]", selectedClassName: "peer-checked:bg-[#D9684A] peer-checked:text-white" },
  announcement: { label: "Anuncio", className: "bg-[#CCD8F4] text-[#4E72C8]", selectedClassName: "peer-checked:bg-[#4E72C8] peer-checked:text-white" },
};

export type PostType = keyof typeof postCategories;
