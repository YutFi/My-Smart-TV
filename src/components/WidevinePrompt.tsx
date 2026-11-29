import { Button, Modal } from './ui';
import { useStore } from '../lib/store';
import { answerWidevine, widevineStore } from '../lib/brave';

export function WidevinePrompt() {
  const { done } = useStore(widevineStore);
  if (!done) return null;
  return (
    <Modal title="Allow protected video in Brave?" onClose={() => answerWidevine(false)} width={50}>
      <div className="flex flex-col gap-[0.7rem]">
        <p className="text-[1.15rem] leading-snug text-white/75">Netflix, Disney+, Prime Video and similar services need <b>Widevine</b>, a Google component that Brave keeps switched off until you allow it. Brave downloads it from Google.</p>
        <Button autoFocus primary icon="✓" onSelect={() => answerWidevine(true)}>Allow Widevine and continue</Button>
        <Button onSelect={() => answerWidevine(false)}>Not now</Button>
        <p className="text-[1rem] leading-snug text-white/50">You can change this later in Brave under Settings → Extensions, or turn it on from MY SMART TV’s Settings → Network.</p>
      </div>
    </Modal>
  );
}
