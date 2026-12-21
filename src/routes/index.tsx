import { createFileRoute } from "@tanstack/react-router";
import { AlbumApp } from "@/components/album-app";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return <AlbumApp />;
}
