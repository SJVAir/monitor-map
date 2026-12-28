<script lang="ts">
	import { untrack } from "svelte";
	import type { Action } from "svelte/action";
	import type { Attachment } from "svelte/attachments";
	import type { DateRange as CalendarRange } from "bits-ui";
	import { parseAbsolute } from "@internationalized/date";
	import Maximize from "@lucide/svelte/icons/maximize";
	import SquareX from "@lucide/svelte/icons/square-x";
	import uPlot from "uplot";
	import "uplot/dist/uPlot.min.css";
	import { getMonitorEntriesCSVUrl } from "@sjvair/sdk/monitors";
	import { RangeCalendar } from "$lib/components/ui/range-calendar";
	import type { PanelPollutant } from "../monitors/panel-pollutant";
	import { monitorsManager } from "../monitors/monitors.svelte";
	import LoadError from "$lib/LoadError.svelte";
	import { DataChartManager } from "./data-chart.svelte";
	import {
		createDateRange,
		dateRangeLabel as formatDateRange,
		extendToNow,
		fileDay,
		includesToday
	} from "./DateRange";
	import { fetchChartData, type ChartMonitor } from "./requests";
	import { getChartConfig } from "./chart-utils";
	import { PACIFIC_TIME_ZONE } from "./pacific-time";
	import { levelColors } from "./level-colors";

	interface Props {
		monitor: ChartMonitor;
		/** The pollutant to chart. Independent of the pollutant the map is coloring by. */
		pollutant: PanelPollutant;
		/** Bumped by the owner whenever fresh data may exist; see the effect below. */
		refreshTick?: number;
	}

	let { monitor, pollutant, refreshTick = 0 }: Props = $props();

	const chartManager = new DataChartManager();
	let expanded = $state(false);
	// The last load failed and there is no earlier chart to keep: an error, not an empty range.
	let loadFailed = $state(false);
	let calendarValue = $state<CalendarRange | undefined>({
		start: parseAbsolute(chartManager.dateRange.start, "America/Los_Angeles"),
		end: parseAbsolute(chartManager.dateRange.end, "America/Los_Angeles")
	});
	let dataRange = $state<CalendarRange | undefined>();
	let calendarOpen = $state(false);
	let dateRangeContainer: HTMLElement | undefined = $state();
	let triggerRebuild: (() => void) | undefined = $state();

	const dateRangeLabel = $derived(formatDateRange(chartManager.dateRange));

	// A request with no entries still resolves to [[], []], so test the x axis, not the tuple.
	const noChartData = $derived(!chartManager.chartData[0]?.length);
	const message = $derived(
		chartManager.loading
			? "Loading Data"
			: noChartData
				? "No Data Available For Selected Date Range"
				: ""
	);
	// Props are read through a $derived: the owner recomputes what it passes on every refresh,
	// and a prop read directly would re-run an effect even when the value is unchanged.
	const monitorId = $derived(monitor.id);
	const monitorType = $derived(monitor.type);
	const chartPollutant = $derived(pollutant);

	// Level definitions and labels are shared metadata, not the map's current selection.
	const entryType = $derived(monitorsManager.meta?.entryType(chartPollutant));
	const pollutantLabel = $derived(entryType?.label ?? "");
	const colors = $derived(levelColors(entryType?.scale ?? null));

	// Reload for another monitor or pollutant, not for a new object describing the same one.
	$effect(() => {
		void monitorId;
		void chartPollutant;
		untrack(() => loadChartData());
	});

	// Whether the chosen range ended on the day it was chosen, so it should follow the present.
	// Remembered, not re-tested per tick: a panel left open past midnight keeps following.
	let live = includesToday(chartManager.dateRange);
	let seenTick = untrack(() => refreshTick);

	// A range that ended in the past cannot gain entries, so only a live one reloads.
	$effect(() => {
		const tick = refreshTick;
		if (tick === seenTick) return;
		seenTick = tick;
		if (!live) return;
		untrack(() => {
			chartManager.dateRange = extendToNow(chartManager.dateRange);
			loadChartData({ silent: true });
		});
	});

	$effect(() => {
		if (!calendarOpen) return;
		function handleDocClick(e: MouseEvent) {
			if (dateRangeContainer && !dateRangeContainer.contains(e.target as Node)) {
				if (!calendarValue?.start || !calendarValue?.end) {
					calendarValue = dataRange;
				}
				calendarOpen = false;
			}
		}
		document.addEventListener("click", handleDocClick);
		return () => document.removeEventListener("click", handleDocClick);
	});

	// Rebuild for new data or anything the chart draws with, and nothing else: `rebuild` runs
	// untracked, so a refreshed copy of the same monitor does not recreate the chart.
	$effect(() => {
		void chartManager.chartData;
		void monitorType;
		void colors;
		void pollutantLabel;
		const rebuild = triggerRebuild;
		untrack(() => rebuild?.());
	});

	const chartAttachment: Attachment<HTMLElement> = (el) => {
		let instance: uPlot | undefined;
		let rafId: number;

		const rebuild = () => {
			if (!chartManager.chartData.length) return;
			const { width, height } = el.getBoundingClientRect();
			if (!width || !height) return;
			const flatData = (chartManager.chartData.slice(1).flat() as (number | null)[]).filter(
				(v): v is number => v !== null
			);
			if (!flatData.length) return;
			instance?.destroy?.();
			el.innerHTML = "";
			const maxDiff = Math.max(...flatData) - Math.min(...flatData);
			const opts = getChartConfig(monitorType, maxDiff, width, height, colors, pollutantLabel);
			// Axis ticks in Pacific time, like the tooltip.
			opts.tzDate = (ts) => uPlot.tzDate(new Date(ts * 1000), PACIFIC_TIME_ZONE);
			instance = new uPlot(opts, chartManager.chartData, el);
		};

		triggerRebuild = rebuild;

		const ro = new ResizeObserver(() => {
			cancelAnimationFrame(rafId);
			rafId = requestAnimationFrame(rebuild);
		});
		ro.observe(el);

		return () => {
			triggerRebuild = undefined;
			cancelAnimationFrame(rafId);
			ro.disconnect();
			instance?.destroy?.();
			el.innerHTML = "";
		};
	};

	let chartRequest = 0;
	let chartController: AbortController | undefined;

	// A closed panel cancels its in-flight fetch.
	$effect(() => () => chartController?.abort());

	// `silent` keeps the current chart on screen while a timed refresh loads.
	async function loadChartData({ silent = false } = {}) {
		const request = ++chartRequest;
		chartController?.abort();
		const controller = (chartController = new AbortController());
		// A refresh that supersedes a load still in flight takes over its loading flag: the
		// superseded load will never clear it.
		const ownsLoading = !silent || chartManager.loading;
		chartManager.loading = ownsLoading;
		if (ownsLoading) loadFailed = false;
		try {
			const data = await fetchChartData(monitor, chartManager.dateRange, pollutant, {
				signal: controller.signal
			});
			// A newer request (another range, monitor, pollutant or refresh) owns the chart now.
			if (request !== chartRequest) return;
			chartManager.chartData = data;
			chartManager.loading = false;
			loadFailed = false;
		} catch (err) {
			// Superseded or closed: the newer call owns `loading` and the chart, so leave both. The
			// time limit doesn't abort this signal, so it counts as a failure.
			if (controller.signal.aborted || request !== chartRequest) return;
			console.error("Failed to load chart data: ", err);
			// A background refresh that failed keeps the chart already on screen.
			if (!ownsLoading) return;
			chartManager.chartData = [];
			chartManager.loading = false;
			loadFailed = true;
		}
	}

	function onUpdate() {
		if (calendarValue?.start && calendarValue?.end) {
			dataRange = calendarValue;
			chartManager.dateRange = createDateRange(dataRange.start, dataRange.end);
			live = includesToday(chartManager.dateRange);
			calendarOpen = false;
			loadChartData();
		}
	}

	function downloadCSV() {
		const url = getMonitorEntriesCSVUrl({
			monitorId: monitor.id,
			entryType: pollutant,
			timestampGte: chartManager.dateRange.start,
			timestampLte: chartManager.dateRange.end
		});
		window.open(url);
	}

	function downloadChart(e: MouseEvent) {
		if (!e.shiftKey) return;
		const canvas = (e.currentTarget as HTMLElement).querySelector(
			"canvas"
		) as HTMLCanvasElement | null;
		if (!canvas) return;
		const link = document.createElement("a");
		const monitorName = monitor.name.split(" ").join("-");
		const start = fileDay(chartManager.dateRange.start);
		const end = fileDay(chartManager.dateRange.end);
		link.download = `${monitorName}_${start}-${end}.png`;
		link.href = canvas.toDataURL();
		link.click();
	}

	type MovableParent = Element & { moveBefore?(node: Node, child: Node | null): void };

	// Element.moveBefore keeps the node's state (focus included) through the move, but WebKit
	// lacks it: there insertBefore moves the node, and focus is put back by hand.
	function moveNode(parent: MovableParent, node: HTMLElement, child: Node | null) {
		if (parent.moveBefore) {
			parent.moveBefore(node, child);
			return;
		}
		const focused = document.activeElement;
		parent.insertBefore(node, child);
		if (focused instanceof HTMLElement && node.contains(focused)) focused.focus();
	}

	// Expanded, the chart moves to the top of the mountpoint, out of the panel's containing
	// block, so `position: fixed` covers the page; collapsed, it moves back into its place.
	const expandable: Action<HTMLElement, boolean> = (node) => {
		const parent = node.parentElement;
		const sibling = node.nextElementSibling;
		const mountpoint = document.getElementById("SJVAirMonitorMap");

		function update(expanded: boolean) {
			if (!parent || !mountpoint) return;
			if (expanded) moveNode(mountpoint, node, mountpoint.firstElementChild);
			else moveNode(parent, node, sibling);
		}

		// It mounts collapsed, already in its place: nothing moves until it expands.
		return { update };
	};
</script>

<div use:expandable={expanded} class="backdrop" class:expanded>
	<div class="chart-panel" class:expanded>
		<div class="flex items-center justify-between gap-2 p-1">
			<div class={["relative", { "flex-1": expanded }]} bind:this={dateRangeContainer}>
				<button
					class="cursor-pointer rounded border border-gray-300 px-2 py-1 text-xs hover:bg-gray-50"
					aria-expanded={calendarOpen}
					onclick={() => (calendarOpen = !calendarOpen)}
				>
					{dateRangeLabel}
				</button>
				{#if calendarOpen}
					<div
						class="absolute top-full left-0 z-50 mt-1 rounded border border-gray-200 bg-white p-2 shadow-lg"
					>
						<RangeCalendar bind:value={calendarValue} maxDays={31} onValueChange={onUpdate} />
					</div>
				{/if}
			</div>

			<button
				class={[
					"cursor-pointer rounded border border-green-400 bg-green-500 px-2 py-1 text-xs font-semibold text-white hover:bg-green-600",
					{ "flex-none": expanded }
				]}
				onclick={downloadCSV}
			>
				<!-- TODO: Get real icon -->
				⬇ Download
			</button>

			<div class={["text-right", { "flex-1": expanded }]}>
				<button
					class="cursor-pointer rounded p-0.5 hover:bg-gray-100"
					onclick={() => (expanded = !expanded)}
					title={expanded ? "Collapse" : "Expand Chart"}
				>
					{#if expanded}
						<SquareX />
					{:else}
						<Maximize size={16} />
					{/if}
				</button>
			</div>
		</div>

		<div class="chart-area relative">
			{#if loadFailed}
				<div class="absolute inset-0 flex items-center justify-center">
					<LoadError message="Couldn't load the chart." onretry={() => loadChartData()} />
				</div>
			{:else if chartManager.loading || noChartData}
				<div
					class="absolute inset-0 flex flex-col items-center justify-center text-center text-2xl font-bold"
				>
					<!-- TODO: Get real icon -->
					<span class:spin={chartManager.loading}>{chartManager.loading ? "↻" : "⚠"}</span>
					<br />
					{message}
				</div>
			{/if}
			<h2
				class="text-center text-xl font-bold"
				class:invisible={chartManager.loading || noChartData}
			>
				{pollutantLabel} Readings
			</h2>
			<button
				aria-label="Download"
				class="chart-canvas"
				class:invisible={chartManager.loading || noChartData}
				onclick={downloadChart}
				{@attach chartAttachment}
			></button>
		</div>
	</div>
</div>

<style>
	.backdrop {
		width: 100%;
	}
	.backdrop.expanded {
		position: fixed;
		inset: 0;
		z-index: 9000;
		background-color: rgba(0, 0, 0, 0.5);
		backdrop-filter: blur(8px);
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.chart-panel {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 1rem;
		padding: 0.5rem 0 1rem;
		width: 100%;
	}
	.chart-panel.expanded {
		width: 90%;
		height: 68vh;
		border-radius: 0.5rem;
		background: white;
		padding: 1rem;
		box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
	}
	.chart-area {
		display: flex;
		flex-direction: column;
		height: 375px;
	}
	.chart-panel.expanded .chart-area {
		flex: 1;
		min-height: 0;
		height: auto;
	}
	.chart-canvas {
		flex: 1;
		min-height: 0;
	}
	.spin {
		display: inline-block;
		animation: spinner 1s linear infinite;
	}
	@keyframes spinner {
		from {
			transform: rotate(0deg);
		}
		to {
			transform: rotate(360deg);
		}
	}
</style>
