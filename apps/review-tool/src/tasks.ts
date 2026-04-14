import { classificationTask } from "@review-tool/task-classification";
import { splitsTask } from "@review-tool/task-splits";

export const taskModules = {
  classification: classificationTask,
  splits: splitsTask,
} as const;

export type SupportedTaskId = keyof typeof taskModules;

export const supportedTaskIds = Object.keys(taskModules) as SupportedTaskId[];

export const isSupportedTaskId = (taskId: string): taskId is SupportedTaskId =>
  taskId in taskModules;

export const getTaskModule = (taskId: SupportedTaskId) => taskModules[taskId];
