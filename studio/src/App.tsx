import { WelcomeScreen } from "./components/WelcomeScreen";
import { Workbench } from "./components/Workbench";
import { useStudioStore } from "./store";

export function App() {
  const store = useStudioStore();

  if (!store.isSetup) {
    return <WelcomeScreen onComplete={store.completeSetup} />;
  }

  return <Workbench store={store} />;
}
