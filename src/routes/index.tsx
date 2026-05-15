import { Header } from "#/components/header";
import { buttonVariants } from "#/components/ui/button";
import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return (
    <main className="relative">
      <Header />
      <section className="relative h-dvh p-32 bg-[url('/hero-bg.png')] bg-no-repeat bg-cover overflow-x-clip">
        <img
          src="/hero-bowl.png"
          alt="hand-crafted bowl"
          className="absolute h-[45dvw] z-1 bottom-0 right-0"
        />
        <div className="max-w-7xl mx-auto space-y-4 mt-30 flex flex-col justify-center">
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
          <Link to="/collection" className={buttonVariants({ variant: "action", size: "action" })}>
            explore the collection
          </Link>
        </div>
      </section>
      <section>

      </section>
    </main>
  );
}
