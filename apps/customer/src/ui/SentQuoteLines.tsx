// The garage quote the studio sent: what the inspection found and each part and labour line.
// The GST sentence shows only when the server's price breakdown carries tax (taxPaise > 0).
import { View } from "react-native";
import { QUOTE_LINE_KIND_LABEL, type SentQuote } from "@autodeck/core";
import { T, rupees } from "./kit";

export function SentQuoteLines({ quote, taxPaise }: { quote: SentQuote; taxPaise: number }) {
  return (
    <View style={{ gap: 8 }}>
      <T role="caption" tone="secondary">What we found</T>
      <T role="body">{quote.findings}</T>
      <View style={{ gap: 6, marginTop: 4 }}>
        {quote.lines.map((l, i) => (
          <View key={i} style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
            <T role="body" style={{ flex: 1 }}>{l.label} <T role="caption" tone="secondary">· {QUOTE_LINE_KIND_LABEL[l.kind]}</T></T>
            <T role="body">{rupees(l.amountPaise)}</T>
          </View>
        ))}
      </View>
      {taxPaise > 0 ? <T role="caption" tone="secondary">Line prices are before GST. The total includes GST.</T> : null}
    </View>
  );
}
