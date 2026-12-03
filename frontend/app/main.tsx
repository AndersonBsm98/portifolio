// Ponto de entrada da SPA: estilos globais, providers e roteador (T012, T025).
//
// O roteador usa `createBrowserRouter` (modo "data" do React Router, ainda sem o modo framework e
// só no cliente) porque o aviso de alterações não salvas usa `useBlocker` (T092), que não existe
// no `<BrowserRouter>`. A tabela de rotas continua declarada em `App.tsx` (rota coringa).
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { SessionProvider } from "@/features/auth/SessionProvider";
import { NewProjectProvider } from "@/features/projects/NewProjectProvider";
import { App } from "./App";
import "./styles/tokens.css";
import "./styles/base.css";

const root = document.getElementById("root");
if (!root) throw new Error("index.html sem #root");

const router = createBrowserRouter([
  {
    path: "*",
    element: (
      <ToastProvider>
        <SessionProvider>
          <NewProjectProvider>
            <App />
          </NewProjectProvider>
        </SessionProvider>
      </ToastProvider>
    ),
  },
]);

createRoot(root).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
