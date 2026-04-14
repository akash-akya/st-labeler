export type StatusMeta = {
  label: string;
  title: string;
};

const humanLabel = (status: string): string => {
  if (status.includes("verified")) {
    return "Approved";
  }

  if (status.includes("change")) {
    return "Changed";
  }

  return "Reviewed";
};

const llmLabel = (status: string): string => {
  if (status.includes("verified")) {
    return "Model ok";
  }

  if (status.includes("change")) {
    return "Model edit";
  }

  return "Model";
};

const fallbackLabel = (status: string): string =>
  status
    .split("_")
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase() + part.slice(1))
    .join(" ");

export const getStatusMeta = (status: string): StatusMeta => {
  if (status === "unverified") {
    return {
      label: "Pending",
      title: "Needs human review",
    };
  }

  if (status.startsWith("human_")) {
    return {
      label: humanLabel(status),
      title: fallbackLabel(status),
    };
  }

  if (status.startsWith("llm_")) {
    return {
      label: llmLabel(status),
      title: fallbackLabel(status),
    };
  }

  return {
    label: fallbackLabel(status),
    title: fallbackLabel(status),
  };
};
