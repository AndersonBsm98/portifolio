/**
 * Dados iniciais do mock (research.md §11). Só existem no modo `VITE_API_MODE=mock` e não entram
 * no build de produção (api/index.ts; verificação em scripts/check-tokens.mjs --dist).
 *
 * Projetos derivados do protótipo (frontendRef/nocturne-prototipo-v2.html): são exemplos para
 * desenvolvimento, não conteúdo do portfólio.
 */
import type { ProjectPrivate } from "../types";

/** Marca que só aparece no bundle quando o mock é incluído (scripts/check-tokens.mjs --dist procura por ela). */
export const SEED_SOURCE = "mock/seed";

export const SEED_IDS = {
  midas: "2d9f5e3a-7c4b-4eaf-9f63-8b4c0d5e1a23",
  lakehouse: "0b7d3c1e-5a2f-4c8e-9d41-6f2a8b3c9e01",
  vendas: "1c8e4d2f-6b3a-4d9f-8e52-7a3b9c4d0f12",
  monitoramento: "3eaf6f4b-8d5c-4fb0-8a74-9c5d1e6f2b34",
  catalogo: "4fb0a05c-9e6d-40c1-9b85-ad6e2f7a3c45",
  rascunhoVazio: "5ac1b16d-af7e-41d2-8c96-be7f3a8b4d56",
  rascunhoPronto: "6bd2c27e-b08f-42e3-9da7-cf8a4b9c5e67",
  rascunhoFalha: "7ce3d38f-c19a-43f4-8eb8-d09b5cad6f78",
  rascunhoGerando: "8df4e490-d2ab-44a5-9fc9-e1ac6dbe7089",
  rascunhoSemNarracao: "9e05f5a1-e3bc-45b6-8adb-f2bd7ecf819a",
} as const;

const VERSION = "1764283200";

/** URLs relativas iguais às do contrato (publicado: `?v=`). */
export function publicMedia(id: string) {
  return {
    video_url: `/media/projects/${id}/video?v=${VERSION}`,
    thumbnail_url: `/media/projects/${id}/thumbnail?v=${VERSION}`,
    audio_url: `/media/projects/${id}/audio?v=${VERSION}`,
  };
}

/** URLs assinadas de rascunho (`exp`, `sig`). */
export function signedMedia(id: string) {
  const sig = "exp=1764290400&sig=mock";
  return {
    video_url: `/media/projects/${id}/video?${sig}`,
    thumbnail_url: `/media/projects/${id}/thumbnail?${sig}`,
    audio_url: `/media/projects/${id}/audio?${sig}`,
  };
}

const NARRATION_MIDAS = `## Visão geral
Painel que acompanha a ocupação de estacionamentos em tempo real.

## Problema
A operação não sabia quais setores lotavam e em que horário.

## Pontos a confirmar
- Confirmar a frequência de leitura dos sensores.

## Como funciona
Os dados chegam de sensores, passam por um pipeline em Airflow e caem num modelo dimensional no Postgres.

## Tecnologias
- Airflow
- Postgres
- Python
- Metabase

## Decisões de engenharia
Modelo dimensional por hora e setor, com cargas incrementais.

## Destaques
Alertas avisam a operação quando um setor passa de 90% e sugerem vagas alternativas.`;

const SPEC_MIDAS = `## Arquitetura
Sensores → fila → Airflow → Postgres (modelo dimensional) → Metabase.

## Qualidade de dados
Checagens de completude por setor a cada carga.

| Camada | Atualização |
|--------|-------------|
| Sensores | 1 min |
| Modelo | 15 min |

Código no [repositório](https://github.com/) · [link inseguro](javascript:alert(1)) · <script>alert(1)</script>`;

const NARRATION_LAKEHOUSE = `## Visão geral
Arquitetura de lakehouse com ingestão, processamento e camada de análise.

## Como funciona
Arquivos brutos chegam ao S3, o Glue cataloga e o Spark transforma em tabelas analíticas.

## Destaques
Camadas bronze, prata e ouro com contratos de esquema.`;

const NARRATION_RASCUNHO = `## Visão geral
Projeto de exemplo com a apresentação gerada e o áudio desatualizado.

## Pontos a confirmar
- Confirmar o volume diário de eventos.`;

interface PublishedSeed {
  id: string;
  icon: ProjectPrivate["icon"];
  title: string;
  description: string;
  technologies: string[];
  technical_spec: string | null;
  duration_seconds: number;
  narrationText: string | null;
  withAudio: boolean;
  size_bytes: number;
  original_filename: string;
  ai_context: string | null;
  published_at: string;
  created_at: string;
}

function published(s: PublishedSeed): ProjectPrivate {
  const m = publicMedia(s.id);
  const hasAudio = s.withAudio && s.narrationText !== null;
  return {
    id: s.id,
    icon: s.icon,
    title: s.title,
    description: s.description,
    technologies: s.technologies,
    technical_spec: s.technical_spec,
    duration_seconds: s.duration_seconds,
    video_url: m.video_url,
    thumbnail_url: m.thumbnail_url,
    narration: { text: s.narrationText, audio_url: hasAudio ? m.audio_url : null },
    published_at: s.published_at,
    status: "published",
    upload_status: "ready",
    ai_context: s.ai_context,
    video: { url: m.video_url, size_bytes: s.size_bytes, original_filename: s.original_filename },
    narration_status: s.narrationText ? "completed" : "pending",
    narration_error: null,
    narration_generated_at: s.narrationText ? s.created_at : null,
    audio_status: hasAudio ? "completed" : "none",
    audio_error: null,
    created_at: s.created_at,
    updated_at: s.published_at,
  };
}

/** Uma cópia nova a cada chamada: o banco em memória pode ser reiniciado (testes). */
export function createSeed(): ProjectPrivate[] {
  const draftReady = signedMedia(SEED_IDS.rascunhoPronto);
  const draftGerando = signedMedia(SEED_IDS.rascunhoGerando);
  const draftSemNarracao = signedMedia(SEED_IDS.rascunhoSemNarracao);
  return [
    // 5 publicados (ordem de `published_at DESC`).
    published({
      id: SEED_IDS.midas,
      icon: "parking",
      title: "Midas Park",
      description: "Ocupação de estacionamentos em tempo real.",
      technologies: ["Airflow", "Postgres", "Python", "Metabase"],
      technical_spec: SPEC_MIDAS,
      duration_seconds: 167,
      narrationText: NARRATION_MIDAS,
      withAudio: true,
      size_bytes: 192937984,
      original_filename: "midas-park-demo.mp4",
      ai_context: "Destacar a modelagem dimensional e os alertas.",
      published_at: "2026-11-27T22:40:00Z",
      created_at: "2026-11-27T22:30:00Z",
    }),
    published({
      id: SEED_IDS.lakehouse,
      icon: "layers",
      title: "Data Lakehouse na AWS",
      description: "Arquitetura de lakehouse com ingestão, processamento e camada de análise.",
      technologies: ["AWS", "Spark", "S3", "Glue"],
      technical_spec: null,
      duration_seconds: 185,
      narrationText: NARRATION_LAKEHOUSE,
      withAudio: false,
      size_bytes: 222298112,
      original_filename: "lakehouse-aws.mp4",
      ai_context: null,
      published_at: "2026-11-20T15:30:00Z",
      created_at: "2026-11-20T14:00:00Z",
    }),
    published({
      id: SEED_IDS.vendas,
      icon: "network",
      title: "Pipeline de Vendas (ETL/ELT)",
      description: "Pipeline completo: ingestão, tratamento, modelagem e análise.",
      technologies: ["Airflow", "dbt", "PostgreSQL"],
      technical_spec: "## Modelagem\nCamadas `staging`, `intermediate` e `marts` no dbt.",
      duration_seconds: 92,
      narrationText: null,
      withAudio: false,
      size_bytes: 100663296,
      original_filename: "pipeline-vendas.mp4",
      ai_context: null,
      published_at: "2026-11-12T10:00:00Z",
      created_at: "2026-11-11T09:00:00Z",
    }),
    published({
      id: SEED_IDS.monitoramento,
      icon: "bar",
      title: "Monitoramento de Dados",
      description: "Observabilidade, qualidade e alertas de pipelines em produção.",
      technologies: ["Python", "SQL", "Grafana"],
      technical_spec: null,
      duration_seconds: 118,
      narrationText: null,
      withAudio: false,
      size_bytes: 73400320,
      original_filename: "monitoramento.mp4",
      ai_context: null,
      published_at: "2026-11-05T18:20:00Z",
      created_at: "2026-11-05T17:00:00Z",
    }),
    published({
      id: SEED_IDS.catalogo,
      icon: "book",
      title: "Catálogo de Dados",
      description: "Dicionário de dados com linhagem e donos de cada tabela.",
      technologies: ["Python", "Airflow", "Great Expectations"],
      technical_spec: "## Linhagem\nExtraída dos DAGs do Airflow a cada execução.",
      duration_seconds: 74,
      narrationText: "## Visão geral\nDicionário de dados com linhagem e donos de cada tabela.",
      withAudio: true,
      size_bytes: 52428800,
      original_filename: "catalogo.mp4",
      ai_context: null,
      published_at: "2026-10-30T12:30:00Z",
      created_at: "2026-10-30T11:00:00Z",
    }),

    // 3 rascunhos.
    {
      id: SEED_IDS.rascunhoVazio,
      icon: "cloud",
      title: "Ingestão em Streaming",
      description: "",
      technologies: [],
      technical_spec: null,
      duration_seconds: null,
      video_url: null,
      thumbnail_url: null,
      narration: { text: null, audio_url: null },
      published_at: null,
      status: "draft",
      upload_status: "empty",
      ai_context: null,
      video: null,
      narration_status: "pending",
      narration_error: null,
      narration_generated_at: null,
      audio_status: "none",
      audio_error: null,
      created_at: "2026-11-28T09:00:00Z",
      updated_at: "2026-11-28T09:00:00Z",
    },
    {
      id: SEED_IDS.rascunhoPronto,
      icon: "database",
      title: "Modelo Dimensional de Eventos",
      description: "Modelagem de eventos de produto para análise de funil.",
      technologies: ["dbt", "PostgreSQL", "Airflow"],
      technical_spec: null,
      duration_seconds: 132,
      video_url: draftReady.video_url,
      thumbnail_url: draftReady.thumbnail_url,
      narration: { text: NARRATION_RASCUNHO, audio_url: null },
      published_at: null,
      status: "draft",
      upload_status: "ready",
      ai_context: "Explicar a granularidade da tabela fato.",
      video: { url: draftReady.video_url, size_bytes: 138412032, original_filename: "eventos.mp4" },
      narration_status: "completed",
      narration_error: null,
      narration_generated_at: "2026-11-27T20:00:00Z",
      audio_status: "outdated",
      audio_error: null,
      created_at: "2026-11-27T19:00:00Z",
      updated_at: "2026-11-27T21:00:00Z",
    },
    {
      id: SEED_IDS.rascunhoFalha,
      icon: "film",
      title: "Painel de Logística",
      description: "Rotas e prazos de entrega por região.",
      technologies: ["Python"],
      technical_spec: null,
      duration_seconds: null,
      video_url: null,
      thumbnail_url: null,
      narration: { text: null, audio_url: null },
      published_at: null,
      status: "draft",
      upload_status: "failed",
      ai_context: null,
      video: null,
      narration_status: "pending",
      narration_error: null,
      narration_generated_at: null,
      audio_status: "none",
      audio_error: null,
      created_at: "2026-11-26T08:00:00Z",
      updated_at: "2026-11-26T08:30:00Z",
    },
    {
      // Geração em andamento: publicar e excluir ficam indisponíveis (US4 cenário 10).
      id: SEED_IDS.rascunhoGerando,
      icon: "rocket",
      title: "Detecção de Anomalias",
      description: "Alertas de desvio em métricas de negócio.",
      technologies: ["Python", "Spark"],
      technical_spec: null,
      duration_seconds: 98,
      video_url: draftGerando.video_url,
      thumbnail_url: draftGerando.thumbnail_url,
      narration: { text: null, audio_url: null },
      published_at: null,
      status: "draft",
      upload_status: "ready",
      ai_context: null,
      video: { url: draftGerando.video_url, size_bytes: 98566144, original_filename: "anomalias.mp4" },
      narration_status: "processing",
      narration_error: null,
      narration_generated_at: null,
      audio_status: "none",
      audio_error: null,
      created_at: "2026-11-25T10:00:00Z",
      updated_at: "2026-11-25T10:05:00Z",
    },
    {
      // Vídeo pronto e apresentação nunca gerada (US6 cenário 1).
      id: SEED_IDS.rascunhoSemNarracao,
      icon: "bar",
      title: "Qualidade de Dados",
      description: "Regras de qualidade e alertas sobre as tabelas do lake.",
      technologies: ["Python", "Great Expectations"],
      technical_spec: null,
      duration_seconds: 75,
      video_url: draftSemNarracao.video_url,
      thumbnail_url: draftSemNarracao.thumbnail_url,
      narration: { text: null, audio_url: null },
      published_at: null,
      status: "draft",
      upload_status: "ready",
      ai_context: null,
      video: { url: draftSemNarracao.video_url, size_bytes: 52428800, original_filename: "qualidade.mp4" },
      narration_status: "pending",
      narration_error: null,
      narration_generated_at: null,
      audio_status: "none",
      audio_error: null,
      created_at: "2026-11-24T09:00:00Z",
      updated_at: "2026-11-24T09:10:00Z",
    },
  ];
}
