import { Info } from "lucide-react";
import { Alert, AlertDescription } from "@/client/components/ui/alert";

export function RankTrackingChangesAlert() {
  return (
    <Alert variant="info">
      <Info />
      <AlertDescription className="text-foreground">
        <p>
          <span className="font-medium">
            Rank tracking now detects and replaces incomplete Google results.
          </span>{" "}
          Since September, Google has been serving incomplete results to all
          rank trackers.{" "}
          <a
            href="https://growbiz10x.com"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium underline underline-offset-4"
          >
            Read what changed
          </a>
        </p>
      </AlertDescription>
    </Alert>
  );
}
