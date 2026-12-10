export function FeedHeader({ fullName, daycareName }: { fullName: string; daycareName: string }) {
  return (
    <header className="mb-6">
      <div className="mb-1 text-[12.5px] font-extrabold tracking-[0.8px] text-[#D9583C]">
        {daycareName.toLocaleUpperCase("es")}
      </div>
      <h1 className="font-heading text-[30px] font-semibold">Buenas, {fullName.split(" ")[0]}</h1>
      <p className="mt-[5px] text-[14.5px] text-muted">
        Los momentos de nuestra guardería
      </p>
    </header>
  );
}
