# Biorefine | Biodiesel Process Simulator

A Python-based process engineering project for the production of biodiesel from waste cooking oil, based on Zhang et al. (2003).

## 1. Process flow

Waste cooking oil contains triglycerides (TG) and free fatty acids (FFA). Acid pretreatment reduces the FFA content before alkaline transesterification. The resulting crude biodiesel is purified, while methanol is recycled and glycerol is recovered as a coproduct.

<img src="data/Biorefine_P&ID.png" width="full">

The diagram represents the ten material-processing units in the model. Heat exchangers act on stream enthalpies rather than appearing as independent inventory states; pumps and mixers are lumped or omitted.

| Equipment | Operation | Principal output or purpose | Model setpoint (°C) |
|---|---|---|---:|
| R-100 | Acid esterification | Converts FFA into fatty acid methyl esters (FAME) | 70 |
| T-100 | Glycerol wash | Separates treated oil from the polar phase | 45 |
| T-101 | Pretreatment methanol recovery | Recycles methanol to R-100 | 28 |
| R-101 | Alkaline transesterification | Converts glycerides into FAME and glycerol | 60 |
| T-201 | Main methanol recovery | Recycles methanol to R-101 | 28 |
| T-301 | Water wash | Separates biodiesel-rich and glycerol-rich streams | 60 |
| R-201 | Neutralisation | Reacts excess NaOH with phosphoric acid | 60* |
| X-302 | Salt separation | Removes modeled solid salts | 60* |
| T-401 | FAME purification | Produces the biodiesel product stream | 190 |
| T-501 | Glycerol purification | Produces the glycerol-rich coproduct | 64 |

\* Default dynamic setpoint for equipment without an explicitly specified temperature. The values above are model parameters, not real-plant operating instructions. The stationary energy model may use distinct top and bottom outlet temperatures.

### Inputs and outputs

The nominal feed is 1,050 kg/h of waste cooking oil, containing 6% FFA by mass and no initial water. Other model inputs include the fresh methanol split, catalyst and washing-agent flow rates, equipment geometry or residence times, recovery factors and temperature setpoints.

The network tracks 14 chemical species: methanol (MeOH), triolein (TG), methyl oleate (FAME), glycerol (GL), sulfuric acid (H2SO4), sodium hydroxide (NaOH), water (H2O), oleic acid (FFA), phosphoric acid (H3PO4), trisodium phosphate (Na3PO4), sodium oleate (SOAP), sodium sulfate (Na2SO4), diolein (DG) and monoolein (MG).

Principal outputs are component mass flow rates (kg/h), tank inventories (kg), temperatures (°C), biodiesel production (kg/h), FAME mass purity, heating and cooling requirements (kW), and mass and energy balance residuals.

## 2. Chemical reactions

### Acid esterification — R-100

FFA reacts reversibly with methanol in the presence of sulfuric acid. Pretreatment reduces the amount of FFA available to form soap in the alkaline stage.

$$
\mathrm{FFA} + \mathrm{MeOH} \rightleftharpoons \mathrm{FAME} + \mathrm{H_2O}
$$

The reversible, concentration-based rate law is

$$
r_1 = a_{cat} k_1(T)
\left(C_{FFA}C_{MeOH} - \frac{C_{FAME}C_{H_2O}}{K_1}\right)
$$

Here, $K_1$ is an assumed equilibrium ratio and $a_{cat}$ scales the rate with the sulfuric acid mass fraction relative to a reference value of 0.008.

### Alkaline transesterification — R-101

The overall reaction is

$$
\mathrm{TG} + 3\mathrm{MeOH} \rightleftharpoons
3\mathrm{FAME} + \mathrm{GL}
$$

The kinetic model resolves this overall reaction into three consecutive reversible steps, catalysed by NaOH:

| Reaction | Reactants and products |
|---|---|
| RXN-02A | TG + MeOH ⇌ DG + FAME |
| RXN-02B | DG + MeOH ⇌ MG + FAME |
| RXN-02C | MG + MeOH ⇌ GL + FAME |

For each step $j$, the forward and reverse reactions use a mass-action-inspired rate law:

$$
r_j = a_{cat}\left(k_{f,j}(T)C_{G_j}C_{MeOH}
- k_{r,j}(T)C_{G_{j+1}}C_{FAME}\right)
$$

$G_j$ denotes the successive glyceride species in the chain TG → DG → MG → GL. The catalyst multiplier is based on the NaOH mass fraction.

Both kinetic models use a reference-temperature form of the Arrhenius equation:

$$
k(T) = k_{ref}\exp\left[
\frac{E_a}{R}\left(\frac{1}{T_{ref}}-\frac{1}{T}\right)
\right]
$$

Temperatures in this equation are in kelvin, $E_a$ is the activation energy (J/mol), and $R$ is the gas constant (J/mol/K). Concentrations are calculated from each reactor's component inventory, molecular weight and estimated liquid volume. Volumetric rates are multiplied by liquid volume to obtain reaction extent rates in kmol/h.

**Source distinction:** Zhang et al. used fixed conversions of 100% FFA esterification and 95% alkaline transesterification because detailed kinetic constants were unavailable. The stationary solver preserves these assumptions with its reference mode. The project's reversible rates extend that model using literature-informed activation energies, relative rate constants and illustrative calibration assumptions. They are not Zhang's original kinetic parameters or experimentally validated rate laws.

The esterification extension uses a forward activation energy of 50.745 kJ/mol, a reference forward constant of 110 m³/(kmol h) at 70°C, and an assumed equilibrium ratio of 5,000. For the transesterification chain, the model uses literature-informed relative forward and reverse rate parameters with an assumed common rate scaling of 60 at the 50°C reference temperature. The absolute kinetic calibration remains provisional.

### Neutralisation — R-201

$$
3\mathrm{NaOH}+\mathrm{H_3PO_4}
\rightarrow \mathrm{Na_3PO_4}+3\mathrm{H_2O}
$$

The dynamic model uses a fast, finite stoichiometric approximation, with a rate equal to 100 per hour multiplied by the limiting reactant amount expressed as reaction extent (kmol). Salt is then separated in X-302.

### Optional side reactions

| Reaction | Equation | Model status |
|---|---|---|
| RXN-04: FFA saponification | FFA + NaOH → SOAP + H2O | Defined; disabled in dashboard simulation |
| RXN-05: Acid carryover | H2SO4 + 2 NaOH → Na2SO4 + 2 H2O | Defined; disabled in dashboard simulation |

The overall TG reaction is not counted again when the three individual kinetic steps are used.

## 3. Mathematical model

### Network connectivity

The plant is assembled from reusable equipment and chemical classes. A routing matrix $A$ maps every equipment outlet port to either another equipment inlet or an external sink.

- 10 logical equipment nodes and 6 external product/waste sinks.
- 17 outlet ports and 14 chemical species.
- $A$ has dimensions 16 × 17; each column sums to one.
- Internal recycle connections return recovered methanol to each reactor.

For the stationary solver, let $F$ be the 10 × 14 matrix of equipment inlets, $B$ the matrix of fresh feed flows, and $G(F)$ the 17 × 14 matrix of calculated equipment outlets.

$$
F = B + A_{int}G(F)
$$

Here, $A_{int}$ is the first ten rows of the routing matrix. The remaining six rows calculate external product and waste streams. Fixed component recovery fractions divide the separator outlets; they do not represent rigorous equilibrium-stage column calculations.

### Explicit routing matrix

The following matrix is generated from the same `PlantNetwork.routing_matrix` used by the solvers. Its **rows are destinations**, and its **columns are source outlet ports**. A value of 1 routes the entire outlet stream into that destination. A value of 0 means no connection. The six sink rows are included so that no external product or waste disappears from the balance.

Each stream identifier below is a column in the matrix.

| Stream | Source port | Destination |
|---|---|---|
| S01 | R-100:out | T-100 |
| S02 | T-100:top | R-101 |
| S03 | T-100:bottom | T-101 |
| S04 | T-101:top | R-100 |
| S05 | T-101:bottom | PRETREATMENT_WASTE |
| S06 | R-101:out | T-201 |
| S07 | T-201:top | R-101 |
| S08 | T-201:bottom | T-301 |
| S09 | T-301:top | T-401 |
| S10 | T-301:bottom | R-201 |
| S11 | R-201:out | X-302 |
| S12 | X-302:top | T-501 |
| S13 | X-302:bottom | SALT_WASTE |
| S14 | T-401:top | BIODIESEL |
| S15 | T-401:bottom | HEAVY_RESIDUE |
| S16 | T-501:top | LIGHT_WASTE |
| S17 | T-501:bottom | GLYCEROL |

```text
Equipment          S01 S02 S03 S04 S05 S06 S07 S08 S09 S10 S11 S12 S13 S14 S15 S16 S17
R-100                0   0   0   1   0   0   0   0   0   0   0   0   0   0   0   0   0
T-100                1   0   0   0   0   0   0   0   0   0   0   0   0   0   0   0   0
T-101                0   0   1   0   0   0   0   0   0   0   0   0   0   0   0   0   0
R-101                0   1   0   0   0   0   1   0   0   0   0   0   0   0   0   0   0
T-201                0   0   0   0   0   1   0   0   0   0   0   0   0   0   0   0   0
T-301                0   0   0   0   0   0   0   1   0   0   0   0   0   0   0   0   0
R-201                0   0   0   0   0   0   0   0   0   1   0   0   0   0   0   0   0
X-302                0   0   0   0   0   0   0   0   0   0   1   0   0   0   0   0   0
T-401                0   0   0   0   0   0   0   0   1   0   0   0   0   0   0   0   0
T-501                0   0   0   0   0   0   0   0   0   0   0   1   0   0   0   0   0
PRETREATMENT_WASTE   0   0   0   0   1   0   0   0   0   0   0   0   0   0   0   0   0
SALT_WASTE           0   0   0   0   0   0   0   0   0   0   0   0   1   0   0   0   0
BIODIESEL            0   0   0   0   0   0   0   0   0   0   0   0   0   1   0   0   0
HEAVY_RESIDUE        0   0   0   0   0   0   0   0   0   0   0   0   0   0   1   0   0
LIGHT_WASTE          0   0   0   0   0   0   0   0   0   0   0   0   0   0   0   1   0
GLYCEROL             0   0   0   0   0   0   0   0   0   0   0   0   0   0   0   0   1
```

For example, S02 (T-100 top) feeds R-101; S04 (T-101 top) returns to R-100; and S07 (T-201 top) returns to R-101. Both methanol recycle loops are therefore resolved by the same routing multiplication as the once-through streams. The two outlet ports of a separator are calculated independently before routing, so the matrix does not need to estimate the split itself.

For any species, e.g. methanol, column multiplication can be read explicitly:

$$
F_{R100,MeOH}=B_{R100,MeOH}+G_{04,MeOH}
$$

$$
F_{R101,MeOH}=B_{R101,MeOH}+G_{02,MeOH}+G_{07,MeOH}
$$

Here, $G_{04,MeOH}$ denotes the methanol flow in outlet stream S04. Let $A_s$ denote the last six rows of $A$; the sink-flow matrix $W$ is

$$
W=A_sG(F)
$$

This structure works for all 14 species at once. For a separator with component-specific top recovery $p_i$, the outlet vectors are

$$
G_{top,i}=p_i F_i,
\qquad G_{bottom,i}=(1-p_i)F_i
$$

The dynamic model applies the same recoveries to the calculated inventory-based outlet flow instead of the stationary inlet flow.

### Stoichiometric matrix

The second matrix is the chemical stoichiometric matrix $S$, with one row per chemical and one column per reaction, in the order used by the chemical register. A negative element consumes the species, and a positive element generates it. The overall RXN-02 reaction is omitted because it is the sum of steps 02A, 02B and 02C.

| Chemical | 01 | 02A | 02B | 02C | 03 | 04* | 05* |
|---|---:|---:|---:|---:|---:|---:|---:|
| MeOH | -1 | -1 | -1 | -1 | 0 | 0 | 0 |
| TG | 0 | -1 | 0 | 0 | 0 | 0 | 0 |
| FAME | 1 | 1 | 1 | 1 | 0 | 0 | 0 |
| GL | 0 | 0 | 0 | 1 | 0 | 0 | 0 |
| H2SO4 | 0 | 0 | 0 | 0 | 0 | 0 | -1 |
| NaOH | 0 | 0 | 0 | 0 | -3 | -1 | -2 |
| H2O | 1 | 0 | 0 | 0 | 3 | 1 | 2 |
| FFA | -1 | 0 | 0 | 0 | 0 | -1 | 0 |
| H3PO4 | 0 | 0 | 0 | 0 | -1 | 0 | 0 |
| Na3PO4 | 0 | 0 | 0 | 0 | 1 | 0 | 0 |
| SOAP | 0 | 0 | 0 | 0 | 0 | 1 | 0 |
| Na2SO4 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| DG | 0 | 1 | -1 | 0 | 0 | 0 | 0 |
| MG | 0 | 0 | 1 | -1 | 0 | 0 | 0 |

*Columns 04 and 05 are optional and inactive in the dashboard simulation.* For each reactor only its applicable reaction columns are evaluated. If the vector of reaction extent rates is $\dot{\boldsymbol{\xi}}$ (kmol/h), the corresponding component mass-generation rate is

$$
\mathbf{r}_m=\mathrm{diag}(MW)S\dot{\boldsymbol{\xi}}
$$

where $MW$ is the vector of molecular weights in kg/kmol. Elemental conservation is checked when reaction objects are created, and the molecular-weight-weighted sum of each stoichiometric column is zero (within floating-point precision).

### Dynamic component mass balance

For component $i$ in physical equipment instance $u$,

$$
\frac{dm_{u,i}}{dt}
= \dot m_{u,i}^{in} - \dot m_{u,i}^{out}
+ MW_i\sum_j \nu_{i,j}\dot\xi_{u,j}
- \dot m_{u,i}^{drain}
$$

where $m_{u,i}$ is the component inventory (kg), $MW_i$ is the molecular weight (kg/kmol), $\nu_{i,j}$ is a signed stoichiometric coefficient, and $\dot\xi_{u,j}$ is the reaction extent rate (kmol/h).

The outlet flow of an online unit is approximated by a hydraulic residence time $\tau_u$:

$$
\dot m_{u,i}^{out}=\frac{m_{u,i}}{\tau_u}
$$

Reactor residence times are estimated once from nominal outlet volumetric flow and 50% working volume. Separator residence times use assumed values. Actual liquid volume is estimated with additive component volumes:

$$
V_u=\sum_i\frac{m_{u,i}}{\rho_i}
$$

Each logical unit has two independent physical instances (A and B), allowing maintenance changeover without copying material inventories.

### Energy balance

The model tracks sensible enthalpy $H_u$ relative to 25°C. With constant component heat capacities,

$$
H_u=\sum_i m_{u,i}c_{p,i}(T_u-T_0)
$$

$$
T_u=T_0+\frac{H_u}{\sum_i m_{u,i}c_{p,i}}
$$

where $H_u$ is in kJ and $c_{p,i}$ is in kJ/(kg K).

The equivalent energy balance, with signed reaction enthalpies and positive net heat supplied to the unit, is

$$
\frac{dH_u}{dt}=\dot H_u^{in}-\dot H_u^{out}
+\dot Q_u-\sum_j\Delta H_j\dot\xi_{u,j}-\dot H_u^{drain}
$$

The code accounts for reaction heat and changing mixture heat capacity in the utility ledger. A first-order thermal controller drives each online unit toward its temperature setpoint, with a default thermal time constant of 0.2 h.

- E-100 recovers heat from esterification effluent to preheat incoming oil.
- E-101 conditions the treated-oil stream before transesterification.
- E-201 conditions the methanol-recovery bottoms before water washing.
- Condenser and reboiler duties are estimated using latent heats and reflux ratios.

The thermodynamic module also contains neutral-species NRTL activity coefficients and experimental flash/LLE routines. The dashboard's mass separations use recovery fractions, not full NRTL-based column simulations or electrolyte equilibrium.

## 4. Numerical solvers

The model uses two complementary solvers. The stationary solver first estimates the nominal flow distribution and reactor residence times. The dynamic solver then calculates how inventories, temperatures, recycle streams and production rates evolve in time. Both use the same material-routing matrix described in Section 3.

### 4.1 Stationary solver: nonlinear recycle iteration

The stationary problem is a set of coupled nonlinear algebraic equations:

$$
R(F)=B+A_{int}G(F)-F=0
$$

Here, $G(F)$ evaluates each reactor or separator at its specified operating conditions. For a reactor, the nonlinear reaction model calculates the outlet composition. For a separator, the outlet is split according to its component recoveries. Reactors in the reference mode use limiting-reactant-constrained conversion; in the kinetic mode, the esterification and three-step transesterification equations are solved for consistent CSTR outlet compositions, using a scalar root search and (for the three-step chain) a small linear-system solve.

The network is not solved by taking an inverse of $A$: the routing matrix is rectangular and the equipment mapping $G$ is nonlinear. Instead, the program uses fixed-point iteration:

$$
F^{(n+1)}=F^{(n)}+\omega\left[B+A_{int}G(F^{(n)})-F^{(n)}\right]
$$

The steps are:

1. Set the initial inlet guess $F^{(0)}=B$ (fresh feeds only, without recycled material).
2. Evaluate each unit at the trial inlet. Assemble its outlet vectors into $G$ in the column order S01–S17.
3. Calculate the new inlet candidate $F^*=B+A_{int}G(F^{(n)})$.
4. Calculate the maximum absolute difference between the candidate and the trial inlets over all units and chemicals (kg/h).
5. If the difference exceeds the tolerance, update the inlet estimate with the relaxation factor $\omega$ and repeat. The default is $\omega=1$.
6. When the difference is at most 10⁻⁹ kg/h, calculate product/waste rates using $A_sG$ and finish the isothermal energy ledger. The solver raises an error if it does not converge within 3,000 iterations (default).

The converged reactor outlet volumetric flow $q_u$ is used to establish a nominal hydraulic residence time:

$$
\tau_u=\frac{0.5 V_{design,u}}{q_u}
$$

The working volume is assumed to be 50% of the geometric reactor volume. Separators without a specified reactor volume use assumed hydraulic time constants. The stationary solution is **not** used to initialise all physical inventories to steady state during start-up; the dynamic model still begins with empty equipment.

### 4.2 Dynamic solver: state vector and coupled ODE system

There are two physical equipment instances (A and B) for every logical unit. For each instance, the state consists of 14 component masses and one sensible enthalpy:

$$
\mathbf{y}_u=
[m_{u,1},\ldots,m_{u,14},H_u]^T
$$

The complete physical state has 20 × 15 = 300 entries. The solver appends 131 cumulative accounting states (14 fresh-feed masses, 98 sink masses including the maintenance drain, 14 reaction-generation masses and five energy ledgers). All 431 variables are integrated in the same ODE system.

For a trial state, the simulator constructs a 20 × 14 inventory matrix $M$ and a 17 × 14 logical outlet matrix $G$. For online unit $u$, its unsplit mass outlet vector is $M_u/\tau_u$; for an isolated or standby unit, it is zero. Separator recoveries determine the contribution to each port. If both A and B are online during changeover, their individual contributions are summed into the same logical outlet port.

Let $B(t)$ be the scheduled fresh-feed matrix. At each evaluation, the logical inlet matrix is

$$
F(t)=B(t)+A_{int}G(t)
$$

and each physical unit receives its share $s_u(t)$ of the logical inlet. During a normal operating period, the active slot has a share of 1 and the standby slot has a share of 0. During the selected unit's changeover, $s_A=1-f$ and $s_B=f$ (for A-to-B transfer), where $f$ ramps from 0 to 1 over the changeover interval.

The physical mass balance in vector form is

$$
\frac{d\mathbf m_u}{dt}
=s_u\mathbf F_{tag(u)}-\mathbf g_u
+\mathrm{diag}(MW)S_u\dot{\boldsymbol{\xi}}_u
-\mathbf d_u
$$

where $\mathbf g_u$ is the unit's total mass outflow, $S_u$ contains only the applicable reaction columns, and $\mathbf d_u$ is the maintenance drain vector. The sensible enthalpy derivative follows the energy balance in Section 3 with routed enthalpy, the thermal controller, reaction terms and maintenance-drain enthalpy.

The system can therefore be written as

$$
\frac{d\mathbf y}{dt}=f(t,\mathbf y)
$$

Unlike stationary iteration, the dynamic right-hand-side uses the instantaneous trial inventories and temperatures. All streams are evaluated at the same trial time, so recycled flows connect the evolving equipment states immediately.

## 5. References

1. Zhang, Y., Dubé, M. A., McLean, D. D., & Kates, M. (2003). Biodiesel production from waste cooking oil: 1. Process design and technological assessment. *Bioresource Technology*, 89, 1–16. https://doi.org/10.1016/S0960-8524(03)00040-3 — reference flowsheet and fixed-conversion baseline.
2. Berrios et al. (2007), *Fuel*. https://doi.org/10.1016/j.fuel.2007.02.002 — literature input for esterification activation energy.
3. *RSC Advances* (2025), Table 7. https://doi.org/10.1039/D5RA07145C — relative transesterification kinetic parameters, with a separate assumed rate scaling.
4. Albuquerque, A. A. A., thesis, Table 4.9 — neutral-species NRTL parameters used in the thermodynamic module.
5. Thermodynamic analysis of methyl oleate production via transesterification (2012). https://doi.org/10.3969/j.issn.0438-1157.2012.06.004 — overall transesterification reaction heat used in the screening model.
