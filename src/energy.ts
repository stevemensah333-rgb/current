/** A room is named by the home layout the user builds (src/home/layout.ts). */
export type Room = string
export type Device = { id: string; monitorId: string; name: string; kind: string; room: Room; watts: number; critical: boolean; on: boolean; online: boolean; reading: number; energy: number; cost: number }
export type Rates = { grid: number; generator: number; battery: number }
export const SOURCE_COLORS = { solar:'var(--yellow)', grid:'var(--grid-color)', battery:'var(--green)', generator:'var(--generator-color)' }
