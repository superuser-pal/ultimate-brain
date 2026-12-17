export interface Results {
  ids: string[];
  page: string;
}

export interface Retriever {
  name: string;
  search(query: string, limit: number): Results;
}

export interface Hit {
  id: string;
  text: string;
}

export function compactPage(query: string, hits: readonly Hit[]): Results {
  return {
    ids: hits.map((hit) => hit.id),
    page: [`Results for: ${query}`, ...hits.map((hit, index) => `${index + 1}. ${hit.id} ${hit.text}`)].join("\n"),
  };
}
