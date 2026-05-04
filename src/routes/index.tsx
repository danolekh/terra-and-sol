import { Button } from "#/components/ui/button";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return (
    <section className="relative h-dvh p-32 bg-[url('hero-bg.png'])]">
      {/*<img
        src="/hero-bg.png"
        alt=""
        className="absolute h-full w-full z-[-5] top-0 left-0"
      />*/}
      <img
        src="/hero-bowl.png"
        alt=""
        className="absolute h-[45dvw] z-[-5] bottom-0 right-0"
      />
      <div className="space-y-4 mt-30 flex flex-col justify-center max-w-xl">
        <h1 className="text-7xl font-bold font-cormorant">
          Crafted by time. <br />
          Delivered instantly.
        </h1>
        <div className="h-0.5 bg-gold w-1/2" />
        <p className="text-lg max-w-sm font-medium">
          Terra & Sol is a curated marketplace for heritage Mediterranean goods.
          From sun-baked ceramics to handwoven linens and extra virgin olive
          oils—sourced with care, delivered with speed.
        </p>
        <Button variant={"action"} size="action">
          explore the collection
        </Button>
      </div>
    </section>
  );
}
