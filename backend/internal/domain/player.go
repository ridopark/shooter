package domain

type Upgrades struct {
	Damage      int `json:"damage"`
	FireRate    int `json:"fireRate"`
	MaxHP       int `json:"maxHp"`
	StartAllies int `json:"startAllies"`
}

type Player struct {
	ID       string   `json:"id"`
	Coins    int      `json:"coins"`
	Upgrades Upgrades `json:"upgrades"`
}

type UpgradeKind string

const (
	UpgradeDamage      UpgradeKind = "damage"
	UpgradeFireRate    UpgradeKind = "fireRate"
	UpgradeMaxHP       UpgradeKind = "maxHp"
	UpgradeStartAllies UpgradeKind = "startAllies"
)

func UpgradeCost(kind UpgradeKind, currentTier int) int {
	base := 10
	switch kind {
	case UpgradeDamage:
		base = 10
	case UpgradeFireRate:
		base = 15
	case UpgradeMaxHP:
		base = 20
	case UpgradeStartAllies:
		base = 30
	}
	cost := base
	for i := 0; i < currentTier; i++ {
		cost *= 2
	}
	return cost
}

func (u *Upgrades) Tier(kind UpgradeKind) int {
	switch kind {
	case UpgradeDamage:
		return u.Damage
	case UpgradeFireRate:
		return u.FireRate
	case UpgradeMaxHP:
		return u.MaxHP
	case UpgradeStartAllies:
		return u.StartAllies
	}
	return 0
}

func (u *Upgrades) Bump(kind UpgradeKind) {
	switch kind {
	case UpgradeDamage:
		u.Damage++
	case UpgradeFireRate:
		u.FireRate++
	case UpgradeMaxHP:
		u.MaxHP++
	case UpgradeStartAllies:
		u.StartAllies++
	}
}
