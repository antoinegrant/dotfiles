/**
 * search_pi_packages: search the pi.dev package catalog from Pi.
 *
 * The catalog (https://pi.dev/packages) lists npm packages with the `pi-package`
 * keyword, so this queries npm's search API for exactly that set. Read-only: one
 * GET to registry.npmjs.org, no files written, no commands run.
 *
 * Adapted from pi-package-search 0.1.1 by Dan Dewhurst (MIT,
 * https://github.com/forjd/pi-package-search). Its install_pi_package tool is left
 * out on purpose: packages are declared in the chezmoi settings template
 * (private_dot_pi/agent/modify_settings.json), never installed with `pi install`.
 */
import { defineTool, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

const NPM_SEARCH_ENDPOINT = "https://registry.npmjs.org/-/v1/search";
const DEFAULT_LIMIT = 5;
const MAX_LIMIT = 20;

interface PackageResult {
	name: string;
	version: string;
	description: string;
	date: string;
	npmUrl: string;
	homepageUrl?: string;
	score: number;
}

interface SearchResult {
	query: string;
	limit: number;
	total: number;
	results: PackageResult[];
}

interface NpmSearchResponse {
	total?: number;
	objects?: Array<{
		package?: {
			name?: string;
			version?: string;
			description?: string;
			date?: string;
			links?: { npm?: string; homepage?: string };
		};
		score?: { final?: number };
		searchScore?: number;
	}>;
}

function normalizeLimit(limit: number | undefined): number {
	if (limit === undefined || Number.isNaN(limit)) return DEFAULT_LIMIT;
	return Math.min(Math.max(Math.trunc(limit), 1), MAX_LIMIT);
}

async function searchPiPackages(query: string, limit: number | undefined, signal?: AbortSignal): Promise<SearchResult> {
	const size = normalizeLimit(limit);
	const trimmed = query.trim();
	const url = new URL(NPM_SEARCH_ENDPOINT);
	url.searchParams.set("text", trimmed ? `keywords:pi-package ${trimmed}` : "keywords:pi-package");
	url.searchParams.set("size", String(size));

	const response = await fetch(url, { headers: { accept: "application/json" }, signal });
	if (!response.ok) {
		throw new Error(`npm search failed with ${response.status} ${response.statusText}`.trim());
	}

	const payload = (await response.json()) as NpmSearchResponse;
	const results = (payload.objects ?? []).map((o): PackageResult => {
		const name = o.package?.name ?? "unknown-package";
		return {
			name,
			version: o.package?.version ?? "0.0.0",
			description: o.package?.description ?? "No description provided.",
			date: o.package?.date ?? "",
			npmUrl: o.package?.links?.npm ?? `https://www.npmjs.com/package/${name}`,
			homepageUrl: o.package?.links?.homepage,
			score: o.score?.final ?? o.searchScore ?? 0,
		};
	});

	return {
		query: trimmed,
		limit: size,
		total: typeof payload.total === "number" ? payload.total : results.length,
		results,
	};
}

function formatResults(result: SearchResult): string {
	const label = result.results.length === 1 ? "pi package" : "pi packages";
	const forQuery = result.query ? ` for "${result.query}"` : "";
	if (result.results.length === 0) return `Found no ${label}${forQuery}. Try a broader query.`;

	let heading = `Found ${result.results.length} ${label}${forQuery}`;
	if (result.total > result.results.length) {
		heading += ` (${result.total} total matches, showing ${result.results.length})`;
	}

	const items = result.results.map((p, i) => {
		const lines = [
			`${i + 1}. ${p.name}@${p.version}${p.date ? ` (published ${p.date.slice(0, 10)})` : ""}`,
			`   ${p.description}`,
			`   Source for the chezmoi settings template: npm:${p.name}`,
			`   npm: ${p.npmUrl}`,
		];
		if (p.homepageUrl) lines.push(`   homepage: ${p.homepageUrl}`);
		return lines.join("\n");
	});

	return `${heading}\n\n${items.join("\n\n")}`;
}

const searchPiPackagesTool = defineTool({
	name: "search_pi_packages",
	label: "Search Pi Packages",
	description:
		"Search the pi.dev package catalog (npm packages tagged pi-package) for Pi extensions, skills, prompt templates and themes.",
	promptSnippet: "Search the pi.dev package catalog (npm packages tagged pi-package) by keywords.",
	promptGuidelines: [
		"Use search_pi_packages when the user wants to find Pi extensions, skills, prompts, themes or other Pi packages; try one or two broader or narrower queries if the first is weak.",
		"Never install Pi packages with `pi install`; a chosen package is reviewed with the pi-package-review skill, then added pinned as npm:<name>@<version> to the $packages list in ~/.local/share/chezmoi/private_dot_pi/agent/modify_settings.json. Version bumps get the same review.",
	],
	parameters: Type.Object({
		query: Type.String({ description: "Search keywords, for example: web search, git, session." }),
		limit: Type.Optional(
			Type.Integer({
				minimum: 1,
				maximum: MAX_LIMIT,
				description: `Maximum number of results to return (1-${MAX_LIMIT}, default ${DEFAULT_LIMIT}).`,
			}),
		),
	}),
	async execute(_toolCallId, params, signal) {
		const result = await searchPiPackages(params.query, params.limit, signal);
		return { content: [{ type: "text", text: formatResults(result) }], details: result };
	},
});

export default function (pi: ExtensionAPI) {
	pi.registerTool(searchPiPackagesTool);
}
