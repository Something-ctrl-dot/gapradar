import PublicHome from "./public-home";

export default function DemoPage() {
  return <PublicHome preview={process.env.NODE_ENV !== "production"}/>;
}
