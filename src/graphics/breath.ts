/** Lets everything else that is waiting go first, so a long step of loading never holds up the rest. */
export const breath = () => new Promise<void>(resolve => setTimeout(resolve))
