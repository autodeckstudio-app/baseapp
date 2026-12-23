// A note box on the check-up. It saves a moment after the typing stops, and at once when the box is left.
// Not onEndEditing: browsers never fire it, so in the web app those notes were lost.
import { useEffect, useRef, useState } from "react";
import { TextInput, type TextInputProps } from "react-native";

const PAUSE_MS = 600;

type Props = Omit<TextInputProps, "value" | "defaultValue" | "onChangeText" | "onBlur"> & { saved: string | null; onSave: (note: string | null) => void };
export function CheckUpNote({ saved, onSave, ...input }: Props) {
  const [text, setText] = useState(saved ?? "");
  const typed = useRef(text);
  const kept = useRef(text);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const save = useRef(onSave);
  save.current = onSave;

  const flush = useRef(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (typed.current === kept.current) return;
    kept.current = typed.current;
    save.current(typed.current || null);
  }).current;

  // A newer note from another phone shows here, but never over something being typed.
  useEffect(() => {
    if (typed.current !== kept.current) return;
    kept.current = typed.current = saved ?? "";
    setText(typed.current);
  }, [saved]);
  useEffect(() => flush, [flush]);

  return (
    <TextInput
      {...input}
      value={text}
      onChangeText={(v) => {
        typed.current = v;
        setText(v);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(flush, PAUSE_MS);
      }}
      onBlur={flush}
    />
  );
}
