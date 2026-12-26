import dataset from "@/data/parents.json";
import { toAgentParent, type AgentParent } from "./agent";
import type { Dataset, Parent } from "./types";

const data = dataset as Dataset;

/** Includes the behaviour type. For the simulation only. */
export const PARENTS: Parent[] = data.parents;

export const PAID_UP_STUDENTS = data.paidUpStudents;

/** What the screens and the agent work with: no behaviour type. */
export const AGENT_PARENTS: AgentParent[] = data.parents.map(toAgentParent);
