from dataclasses import dataclass, field
import numpy as np
from models.learning_irt import IRTItem, IRTNode, IRTPolicy, IRTEstimate


def log_likelihood(item: IRTItem, result: dict, grid):
    if not result.get("answered", True):
        return None
    if item.model == "2pl":
        value = result.get("correct")
        if value not in (0, 1):
            return None
        z = item.a * grid - item.b
        return -np.logaddexp(0, -z if value else z)
    score = result.get("level")
    if score not in item.score_values:
        return None
    steps = item.a * (grid[None, :] - item.eta - np.array(item.tau)[:, None])
    logits = np.vstack([np.zeros(len(grid)), np.cumsum(steps, axis=0)])
    return logits[item.score_values.index(score)] - np.logaddexp.reduce(logits, axis=0)

@dataclass
class Node:
    config: IRTNode | None
    output: object
    evidence: list = field(default_factory=list)
    children: list = field(default_factory=list)

def infer(root: Node, policy: IRTPolicy, points=161):

    def upward(node, mean, sd):
        node.output.level = None
        node.output.estimate = IRTEstimate()
        grid = np.linspace(mean - 8 * sd, mean + 8 * sd, points)
        local = np.zeros(points)
        count = 0
        for evidence in node.evidence:
            likelihood = log_likelihood(evidence.irt, evidence.result, grid)
            if likelihood is not None:
                local += likelihood
                count += 1
        children = []
        for child in node.children:
            config = child.config
            if config is None:
                continue
            state = upward(child, config.mean + config.loading * mean,np.hypot(config.sd, config.loading * sd))
            transition = -0.5 * ((state["grid"][None, :] - config.mean - config.loading * grid[:, None]) / config.sd) ** 2
            transition -= np.logaddexp.reduce(transition, axis=1)[:, None]
            message = np.logaddexp.reduce(transition + state["inside"][None, :], axis=1)
            children.append((state, transition, message))
            count += state["count"]
        inside = local + sum((message for _, _, message in children), np.zeros(points))
        return dict(node=node, grid=grid, local=local, inside=inside, count=count, children=children)

    def downward(state, outside):
        log_posterior = state["inside"] + outside
        posterior = np.exp(log_posterior - np.logaddexp.reduce(log_posterior))
        node, grid = state["node"], state["grid"]
        theta = float(posterior @ grid)
        sd = float(np.sqrt(posterior @ (grid - theta) ** 2))
        cdf = np.cumsum(posterior) - posterior / 2
        probabilities = [float(1 - np.interp(c, grid, cdf, left=0, right=1)) for c in node.config.cutpoints]
        for i, (child, transition, _) in enumerate(state["children"]):
            cavity = outside + state["local"] + sum(
                (message for j, (_, _, message) in enumerate(state["children"]) if i != j), np.zeros(points),
            )
            downward(child, np.logaddexp.reduce(cavity[:, None] + transition, axis=0))
        status = "estimated"
        if state["count"] == 0 or (
                not node.children and state["count"] < policy.min_evidence) or (
                node.children and sum(child["node"].output.level is not None for child, _, _ in state["children"])
                < min(policy.min_children, len(node.children))):
            status = "insufficient_evidence"
        elif not probabilities:
            status = "uncalibrated"
        elif sd > policy.max_sd:
            status = "insufficient_precision"
        else:
            levels = [i for i, p in enumerate(probabilities, 1) if p >= policy.q]
            if levels:
                node.output.level = max(levels)
            else:
                status = "below_first_milestone" if probabilities[0] <= 1 - policy.q else "insufficient_precision"
        node.output.estimate = IRTEstimate(theta=theta, sd=sd, evidence_count=state["count"], milestone_probabilities=probabilities, status=status)

    if root.config is not None:
        state = upward(root, root.config.mean, root.config.sd)
        prior = -0.5 * ((state["grid"] - root.config.mean) / root.config.sd) ** 2
        downward(state, prior)
