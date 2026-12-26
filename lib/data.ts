import dataset from "@/data/parents.json";
import { toAgentParent, type AgentParent } from "./agent";
import type { Dataset } from "./types";

const data = dataset as Dataset;

export const PAID_UP_STUDENTS = data.paidUpStudents;

/** What the screens and the agent work with: no behaviour type. */
export const AGENT_PARENTS: AgentParent[] = data.parents.map(toAgentParent);
